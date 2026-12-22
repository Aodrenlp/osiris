"""Contexte de l’utilisateur : les sources branchées, ce que l'IA sait de lui, le travail en cours.

Trois étages (vision du 2026-12-20) :
1. les sources, branchées comme des plugins (chacune : un id, un nom, un dossier, un état on/off) ;
2. ce qu'Iris sait de lui : moi.md, casquettes.md, profil/ ;
3. le travail en cours : les projets (lus dans les mémoires des sources), les listes et le board.

Utilisé par la page Contexte d'Iris (/root/iris-workspace/extensions/contexte) et par le CLI `iris-contexte`.
On ne fait que LIRE les sources ; l'état on/off est dans _iris/sources.json.
"""
from __future__ import annotations

import json
import os
import re
import time
from pathlib import Path

ROOT = Path(os.environ.get("CONTEXTE_DIR", "/root/contexte"))
STATE = ROOT / "_iris" / "sources.json"

# Le catalogue des sources. `kind` dit comment la lire ; `path` où. Une source « a_venir » est montrée sans être lue.
CATALOG = [
    {"id": "harness", "name": "Mémoires Harness Maxxing", "kind": "workspace", "path": "/root/maxxing",
     "desc": "Les memory.md de tous mes projets et topics dans Harness : décisions, état, préférences."},
    {"id": "iris", "name": "Mémoires d'Iris", "kind": "workspace", "path": "/root/iris-workspace",
     "desc": "Les memory.md des projets ouverts dans Iris."},
    {"id": "conversations", "name": "Mes conversations avec les IA", "kind": "conversations",
     "path": "/root/.claude/projects", "desc": "Ce que je dicte à Claude dans Harness et Iris : là où je pense à voix haute. Lu par la carte."},
    {"id": "obsidian", "name": "Coffre Obsidian IRIS", "kind": "obsidian",
     "desc": "Lu en direct sur le Mac (SSD), sans copie, quand Harness Link est ouvert. Lecture seule, jamais le dossier Coffre/."},
    {"id": "granola", "name": "Granola", "kind": "a_venir", "desc": "Notes de réunions et d'appels."},
]
SKIP_PROJECTS = {"system"}   # Harness lui-même : pas un sujet de vie


def _state() -> dict:
    try:
        return json.loads(STATE.read_text())
    except (OSError, ValueError):
        return {}


def set_source(sid: str, on: bool) -> None:
    st = _state()
    st.setdefault("off", [])
    st["off"] = [x for x in st["off"] if x != sid] + ([] if on else [sid])
    STATE.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(st, ensure_ascii=False, indent=2))
    tmp.replace(STATE)


def _first_paragraph(claude_md: Path) -> str:
    """La description d'un projet = le premier paragraphe sous le titre de son CLAUDE.md."""
    try:
        lines = claude_md.read_text(errors="replace").splitlines()
    except OSError:
        return ""
    out: list[str] = []
    for ln in lines:
        s = ln.strip()
        if s.startswith("#") and not out:
            continue
        if not s:
            if out:
                break
            continue
        if s.startswith("@") or s.startswith("#"):
            break
        out.append(s)
    return " ".join(out)


DATE = re.compile(r"(\d{4}-\d{2}-\d{2})")


def _bullets(md: Path) -> list[dict]:
    """Les puces d'un memory.md, avec leur date si elles en ont une."""
    try:
        text = md.read_text(errors="replace")
    except OSError:
        return []
    items = []
    for ln in text.splitlines():
        if not ln.startswith("- "):
            continue
        t = ln[2:].strip()
        m = DATE.search(t[:40])
        items.append({"date": m.group(1) if m else None, "text": t})
    return items


def _mem_files(root: Path) -> list[Path]:
    files = []
    if (root / "memory.md").is_file():
        files.append(root / "memory.md")
    files += sorted(root.glob("projects/*/memory.md")) + sorted(root.glob("projects/*/topics/*/memory.md"))
    return files


def sources() -> list[dict]:
    off = set(_state().get("off", []))
    out = []
    for s in CATALOG:
        d = {k: s[k] for k in ("id", "name", "desc", "kind")}
        d["on"] = s["kind"] != "a_venir" and s["id"] not in off
        if s["kind"] == "workspace":
            files = _mem_files(Path(s["path"]))
            d["path"] = s["path"]
            d["files"] = len(files)
            d["facts"] = sum(len(_bullets(f)) for f in files)
            d["updated"] = max((f.stat().st_mtime for f in files), default=None)
        elif s["kind"] == "conversations":
            files = [f for r in ("/root/.claude/projects", "/root/.claude-iris/projects") for f in Path(r).glob("*/*.jsonl")
                     if "claude-test" not in str(f) and "-tmp-" not in str(f)]
            d["files"] = len(files)
            d["updated"] = max((f.stat().st_mtime for f in files), default=None)
        elif s["kind"] == "daylist":
            try:
                import daylist_lib as DL   # même dossier (bin/)
                st = DL.status()
            except Exception:   # noqa: BLE001 - la page Contexte ne doit jamais tomber à cause de Daylist
                st = {"connected": False}
            d["on"] = st["connected"]
            d["connected"] = st["connected"]
            d["since"] = st.get("since")
            if not st["connected"]:
                d["desc"] = "Pas encore connecté : page Listes -> « Connecter Daylist »."
        elif s["kind"] == "obsidian":
            d.update(_obsidian())
        out.append(d)
    return out


VAULT = os.environ.get("COFFRE") or (ROOT / "coffre.txt").read_text().strip() if (ROOT / "coffre.txt").exists() else os.environ.get("COFFRE", "")


def _obsidian() -> dict:
    """Le Mac qui porte le coffre est-il joignable ? (appareil Harness Link macOS confirmé)."""
    devs_file = Path(os.environ.get("MAXXING_STATE", "/var/lib/iris")) / "devices" / "devices.json"
    try:
        devs = json.loads(devs_file.read_text()).get("devices", [])
    except Exception:   # noqa: BLE001
        devs = []
    mac = next((x for x in devs if x.get("os") == "darwin" and x.get("confirmed")), None)
    if not mac:
        return {"device": None, "online": False, "vault": VAULT}
    online = None   # inconnu hors du serveur d'Iris (CLI)
    try:
        from maxxing.devices.hub import _hub
        online = _hub.online(mac["id"])
    except Exception:   # noqa: BLE001
        pass
    return {"device": mac.get("name"), "online": online, "last_seen": mac.get("last_seen"), "vault": VAULT}


def projects(limit_facts: int = 3) -> list[dict]:
    """Les projets vus par les sources actives (dédoublonnés par nom : la plus récente gagne)."""
    by_name: dict[str, dict] = {}
    for s in sources():
        if not s["on"] or s["kind"] != "workspace":
            continue
        for pdir in sorted(Path(s["path"]).glob("projects/*/")):
            name = pdir.name
            if name in SKIP_PROJECTS:
                continue
            mems = [pdir / "memory.md"] + sorted(pdir.glob("topics/*/memory.md"))
            mems = [m for m in mems if m.is_file()]
            if not mems:
                continue
            updated = max(m.stat().st_mtime for m in mems)
            # plus récent d'abord ; à date égale, la puce écrite plus bas dans le fichier est la plus récente
            facts = [(b["date"], i, b) for m in mems for i, b in enumerate(_bullets(m)) if b["date"]]
            facts = [b for _, _, b in sorted(facts, key=lambda x: (x[0], x[1]), reverse=True)]
            last = facts[0]["date"] if facts else None
            prev = by_name.get(name)
            if prev and (prev["last"] or "") >= (last or ""):
                continue   # une copie (ex. Iris copiée de Harness) ne remplace pas l'original sans fait plus récent
            by_name[name] = {
                "id": name, "source": s["id"], "path": str(pdir),
                "desc": _first_paragraph(pdir / "CLAUDE.md"),
                "topics": sorted(p.name for p in pdir.glob("topics/*/") if p.is_dir()),
                "updated": updated,
                "last": last,
                "recent": [_short(b["text"]) for b in facts[:limit_facts]],
            }
    return sorted(by_name.values(), key=lambda p: (p["last"] or "", p["updated"]), reverse=True)


def _short(t: str, n: int = 220) -> str:
    t = re.sub(r"\*\*|`", "", t)
    return t if len(t) <= n else t[: n - 1].rsplit(" ", 1)[0] + "…"


def knowledge() -> list[dict]:
    """Ce qu'Iris sait de l’utilisateur : les fichiers du contexte, dans l'ordre des couches."""
    files = [ROOT / "moi.md", ROOT / "casquettes.md"] + sorted((ROOT / "profil").glob("*.md"))
    out = []
    for f in files:
        if not f.is_file():
            continue
        text = f.read_text(errors="replace")
        body = re.sub(r"\A---\n.*?\n---\n", "", text, flags=re.S)
        m = re.search(r"^# (.+)$", body, re.M)
        out.append({
            "file": str(f), "title": m.group(1).strip() if m else f.stem,
            "draft": "draft-ia" in text[:300], "updated": f.stat().st_mtime,
            "body": body[m.end():].strip() if m else body.strip(),
        })
    return out


def summary() -> dict:
    return {"sources": sources(), "knowledge": knowledge(), "projects": projects(), "now": time.time()}
