"""Osiris: a copy of a project in a folder of the user's own computer (Harness Link).

One way, server -> computer. « Copier maintenant » sends the whole project; the automatic copies send only what changed
on the server since the last one, so a file worked on over there stays as it is unless the server's own version of it
changed too - and then the computer's version is kept in _avant/<date>/, never lost. Nothing is ever deleted there.
The folder is also written in the project's CLAUDE.md, so that a session can be asked to work in it.
"""
from __future__ import annotations

import asyncio
import base64
import contextlib
import hashlib
import io
import json
import logging
import os
import re
import secrets
import shlex
import tarfile
import tempfile
import time
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import config, devices, workspace
from ..devices import store
from ..devices.hub import DeviceError, hub
from ..security import require_auth

log = logging.getLogger("maxxing.maccopy")
router = APIRouter(prefix="/api/mac-copy", tags=["mac-copy"], dependencies=[Depends(require_auth)])

SKIP_DIRS = {".git", "node_modules", ".venv", "venv", "__pycache__", ".next", ".cache", ".turbo", "worktrees"}
FILE_LIMIT = 300 * 1024 ** 2          # one file: bigger ones are left on the server (and counted)
TOTAL_LIMIT = 3 * 1024 ** 3
CHUNK = 512 * 1024
EVERY_S = 120.0                       # how often the waiting and automatic copies are looked at
RETRY_S = 900.0                       # after a failure, before the next try on its own
NOTE = ("<!-- copie-mac -->", "<!-- /copie-mac -->")

_busy: set[str] = set()
_tasks: set[asyncio.Task] = set()
_loop_task: asyncio.Task | None = None


def _state_file() -> Path:
    return config.state_dir() / "maccopy.json"


def load() -> dict:
    try:
        d = json.loads(_state_file().read_text())
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def change(project: str, **values) -> dict:
    """Read, change, write (only ever called on the event loop: no two writers)."""
    d = load()
    d[project] = {**d.get(project, {}), **values}
    tmp = _state_file().with_suffix(".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False))
    os.replace(tmp, _state_file())
    return d[project]


def forget(project: str) -> None:
    d = load()
    if d.pop(project, None) is not None:
        _state_file().write_text(json.dumps(d, ensure_ascii=False))


# ---- what is copied --------------------------------------------------------------------------------
def bases(project: str) -> list[Path]:
    """The project's folders on this server: Harness Maxxing's of the same name first (Osiris shows both as one in
    its Files tab), then this workspace's, which wins."""
    here = workspace.project_dir(project)
    other = Path("/root/maxxing/projects") / project
    out = [other] if other.is_dir() and other.resolve() != here.resolve() else []
    return out + [here]


def files(project: str) -> tuple[dict[str, Path], int]:
    """-> ({path inside the copy: file on the server}, how many were left out for their size)."""
    out: dict[str, Path] = {}
    big = 0
    total = 0
    for base in bases(project):
        for folder, dirs, names in os.walk(base):
            dirs[:] = [x for x in dirs if x not in SKIP_DIRS]
            for name in names:
                p = Path(folder) / name
                rel = p.relative_to(base).as_posix()
                if p.is_symlink() or not p.is_file() or "\n" in rel or "\t" in rel or name == ".DS_Store":
                    continue
                size = p.stat().st_size
                if size > FILE_LIMIT or total + size > TOTAL_LIMIT:
                    big += 1
                    continue
                total += size
                out[rel] = p
    for name in ("CLAUDE.md", "memory.md"):           # the context every session of the server starts with
        p = workspace.root() / name
        if p.is_file():
            out[f"_contexte-general/{name}"] = p
    return out, big


def _sha(p: Path) -> str:
    h = hashlib.sha1()
    with p.open("rb") as f:
        while block := f.read(1 << 20):
            h.update(block)
    return h.hexdigest()


def pack(project: str, sent: dict, full: bool) -> tuple[Path | None, dict, int, int]:
    """The archive to send -> (file or None when nothing changed, the new record of what was sent, how many files,
    how many left out). `sent`: {path: [sha1, size, mtime_ns]} of the last copy."""
    found, big = files(project)
    record, send = {}, []
    for rel, p in sorted(found.items()):
        st = p.stat()
        old = sent.get(rel)
        same = old and old[1] == st.st_size and old[2] == st.st_mtime_ns
        sha = old[0] if same else _sha(p)
        record[rel] = [sha, st.st_size, st.st_mtime_ns]
        if full or not old or old[0] != sha:
            send.append((rel, p, old[0] if old else "-"))
    if not send:
        return None, record, 0, big
    fd, name = tempfile.mkstemp(prefix="osiris-copie-", suffix=".tar.gz", dir=config.state_dir())
    os.close(fd)
    with tarfile.open(name, "w:gz", compresslevel=5) as tar:
        listing = "".join(f"{prev}\t{rel}\n" for rel, _p, prev in send).encode()
        info = tarfile.TarInfo("liste")
        info.size = len(listing)
        tar.addfile(info, io.BytesIO(listing))
        for rel, p, _prev in send:
            tar.add(p, arcname=f"f/{rel}", recursive=False)
    return Path(name), record, len(send), big


# ---- on the computer -------------------------------------------------------------------------------
def clean_folder(raw: str) -> str:
    """A path as pasted (quotes, « \\ » before the spaces) -> an absolute or ~/ folder, not a whole disk or home."""
    s = (raw or "").strip()
    if len(s) > 1 and s[0] == s[-1] and s[0] in "'\"":
        s = s[1:-1]
    s = s.replace("\\ ", " ").rstrip("/")
    parts = [x for x in s.split("/") if x]
    ok = (s.startswith("/") and len(parts) >= 3) or (s.startswith("~/") and len(parts) >= 2)
    if not ok or ".." in parts or re.search(r"[\x00-\x1f]", s):
        raise ValueError("Colle le chemin complet d'un dossier, par exemple ~/Documents/Mon projet.")
    return s


def _quoted(folder: str) -> str:
    return '"$HOME"/' + shlex.quote(folder[2:]) if folder.startswith("~/") else shlex.quote(folder)


def script(folder: str, archive: str, stamp: str) -> str:
    """Unpacks the archive into the folder (bash / zsh / sh). A file that differs from what was sent last time is
    moved to _avant/<stamp>/ before being replaced. Prints « kept N »."""
    return f"""set -e
cd {shlex.quote(folder)}
A={shlex.quote(archive)}
T=$(mktemp -d)
trap 'rm -rf "$T" "$A"' EXIT
tar -xzf "$A" -C "$T"
sum() {{ if command -v shasum >/dev/null 2>&1; then shasum "$1"; else sha1sum "$1"; fi | cut -c1-40; }}
TAB=$(printf '\\t')
kept=0
while IFS="$TAB" read -r prev rel; do
  src="$T/f/$rel"
  if [ -f "./$rel" ] && ! cmp -s "$src" "./$rel" && [ "$(sum "./$rel")" != "$prev" ]; then
    mkdir -p "_avant/{stamp}/$(dirname "./$rel")"
    mv "./$rel" "_avant/{stamp}/$rel"
    kept=$((kept+1))
  fi
  mkdir -p "$(dirname "./$rel")"
  mv -f "$src" "./$rel"
done < "$T/liste"
echo "kept $kept"
"""


async def _exec(did: str, cmd: str, secs: int = 600) -> str:
    r = await hub().request(did, {"t": "exec", "cmd": cmd, "cwd": "", "timeout": secs}, timeout=secs + 30)
    if r.get("code") != 0:
        raise ValueError(f"Le Mac a refusé : {str(r.get('err') or r.get('out') or '').strip()[-200:]}")
    return str(r.get("out") or "")


async def _send(did: str, src: Path, dest: str) -> None:
    off, part = 0, secrets.token_hex(6)
    with src.open("rb") as f:
        while True:
            chunk = await asyncio.to_thread(f.read, CHUNK)
            await hub().request(did, {"t": "file_write", "path": dest, "offset": off, "truncate": off == 0,
                                      "data": base64.b64encode(chunk).decode(), "part": part,
                                      "done": len(chunk) < CHUNK}, timeout=120)
            off += len(chunk)
            if len(chunk) < CHUNK:
                return


def usable() -> list[dict]:
    """The computers a copy can go to (macOS / Linux, in Control, Terminal on)."""
    if not devices.feature_on():
        return []
    return [{"id": d["id"], "name": d.get("name") or d["id"], "online": hub().online(d["id"]),
             "ready": hub().function(d, "terminal") == "on" or not hub().online(d["id"])}
            for d in store.devices() if d.get("os") in ("darwin", "linux") and d.get("confirmed") and d.get("mode") == "control"]


async def copy(project: str, full: bool) -> None:
    if project in _busy:
        return
    _busy.add(project)
    archive = None
    try:
        conf = load().get(project) or {}
        did, folder = conf.get("device"), conf.get("folder")
        if not did or not folder or not hub().online(did):
            return
        dev = store.get(did)
        if not dev or dev.get("mode") != "control" or hub().function(dev, "terminal") != "on":
            raise ValueError("Active la fonction Terminal de cet ordinateur (Réglages → Appareils).")
        full = full or bool(conf.get("pending"))
        archive, record, count, big = await asyncio.to_thread(pack, project, conf.get("sent") or {}, full)
        if archive is None:
            change(project, error="", sent=record)
            return
        out = await _exec(did, f"mkdir -p {_quoted(folder)} && cd {_quoted(folder)} && printf 'DIR=%s\\nHOME=%s\\n' \"$(pwd)\" \"$HOME\"", 60)
        where, home = (((re.search(rf"^{k}=(.*)$", out, re.M) or [None, ""])[1]).rstrip("/") for k in ("DIR", "HOME"))
        if not where.startswith("/") or where == home:          # (a login shell may print before: only marked lines count)
            raise ValueError("Choisis un dossier à part, pas ton dossier personnel.")
        remote = f"{where}/.osiris-copie-{secrets.token_hex(4)}.tar.gz"
        await _send(did, archive, remote)
        run = script(where, remote, time.strftime("%Y-%m-%d %Hh%M%S"))
        out = await _exec(did, "/bin/sh -c " + shlex.quote(run))      # one known shell, not the person's
        kept = int((re.search(r"kept (\d+)", out) or [0, 0])[1])
        if project in load():                                   # removed meanwhile: not written back
            change(project, sent=record, last=time.time(), count=count, total=len(record), kept=kept, left=big,
                   pending=False, error="", failed=0, path=where)
    except Exception as e:  # noqa: BLE001 - said in the panel, tried again by the loop
        log.warning("copy of %s to a device failed: %s", project, e)
        if project in load():
            why = str(e)[:300] if isinstance(e, (ValueError, DeviceError)) else "La copie s'est interrompue (Mac en veille ou déconnecté ?)."
            change(project, error=why, failed=time.time())
    finally:
        _busy.discard(project)
        if archive:
            with contextlib.suppress(OSError):
                archive.unlink()


def _start(project: str, full: bool) -> None:
    t = asyncio.create_task(copy(project, full))
    _tasks.add(t)
    t.add_done_callback(_tasks.discard)


async def _watch() -> None:
    while True:
        await asyncio.sleep(EVERY_S)
        try:
            for project, conf in load().items():
                if ((conf.get("pending") or conf.get("auto")) and hub().online(conf.get("device", ""))
                        and time.time() - conf.get("failed", 0) > RETRY_S):
                    await copy(project, False)
        except Exception:  # noqa: BLE001 - the loop never dies
            log.exception("automatic copies")


async def startup() -> None:
    global _loop_task
    _loop_task = asyncio.create_task(_watch())


async def shutdown() -> None:
    if _loop_task:
        _loop_task.cancel()


# ---- the note in the project's CLAUDE.md -----------------------------------------------------------
def note(project: str, folder: str, device: str) -> None:
    f = workspace.project_dir(project) / "CLAUDE.md"
    if not f.is_file():
        return
    text = re.sub(rf"\n*{NOTE[0]}.*?{NOTE[1]}\n*", "\n\n", f.read_text(encoding="utf-8"), flags=re.S).rstrip() + "\n"
    if folder:
        text += (f"\n{NOTE[0]}\n## Copie sur le Mac\n"
                 f"Une copie de ce projet vit dans `{folder}` sur l'appareil « {device} » (Harness Link), faite par Osiris, "
                 "du serveur vers le Mac. Si on te demande de travailler **en local** (ou « sur le Mac »), fais-le dans ce "
                 "dossier avec `mcp__harness-devices__run`, pas dans les fichiers du serveur, et dis-le : ces changements "
                 f"restent sur le Mac tant qu'on ne les rapatrie pas (`get_file`).\n{NOTE[1]}\n")
    f.write_text(text, encoding="utf-8")


# ---- API -------------------------------------------------------------------------------------------
class Body(BaseModel):
    device: str = Field(default="", max_length=64)
    folder: str = Field(default="", max_length=600)
    auto: bool = False


def _project(name: str) -> str:
    try:
        if not workspace.project_dir(name).is_dir():
            raise ValueError
    except Exception:  # noqa: BLE001 - a bad name or no such project
        raise HTTPException(404, detail={"error": "not_found", "message": "Projet inconnu."}) from None
    return name


def status(project: str) -> dict:
    conf = {k: v for k, v in (load().get(project) or {}).items() if k != "sent"}
    return {"devices": usable(), "copy": conf or None, "busy": project in _busy}


@router.get("/{project}")
async def get(project: str):
    return status(_project(project))


@router.put("/{project}")
async def put(project: str, body: Body):
    _project(project)
    if not body.folder.strip():
        forget(project)
        note(project, "", "")
        return status(project)
    try:
        folder = clean_folder(body.folder)
    except ValueError as e:
        raise HTTPException(400, detail={"error": "bad_folder", "message": str(e)}) from None
    dev = next((d for d in usable() if d["id"] == body.device), None)
    if not dev:
        raise HTTPException(400, detail={"error": "no_device", "message": "Choisis un ordinateur avec la fonction Terminal."})
    old = load().get(project) or {}
    moved = old.get("folder") != folder or old.get("device") != body.device
    change(project, device=body.device, device_name=dev["name"], folder=folder, auto=body.auto,
           **({"sent": {}, "last": 0, "pending": True, "error": "", "failed": 0} if moved else {}))
    note(project, folder, dev["name"])
    if moved and dev["online"]:
        _start(project, True)
    return status(project)


@router.post("/{project}/now")
async def now(project: str):
    _project(project)
    conf = load().get(project)
    if not conf:
        raise HTTPException(400, detail={"error": "no_folder", "message": "Indique d'abord le dossier."})
    change(project, pending=True, error="", failed=0)   # offline: it leaves as soon as the computer is back
    if hub().online(conf.get("device", "")):
        _start(project, True)
        await asyncio.sleep(0)
    return status(project)
