"""Share links for HTML pages, like a published artifact: GET /s/<id>, managed by /api/shares (signed in).

- A share is a COPY of the page taken when it is shared (`<state>/shares/<id>/`): the page and the files of its
  folder that it names (styles, scripts, pictures, fonts, media - `filesite.ASSETS`, never another page, a note or
  a data file). Later edits of the source change nothing until the owner updates the copy.
- `public`: anyone holding the link. Private: a signed-in browser of this server only. Either way the id is random
  and the owner can stop the share, which deletes the copy.
- The page is served like a preview (filesite.py): `Content-Security-Policy: sandbox` without allow-same-origin,
  so it never reaches the UI session. A sandboxed page sends no cookie for its own files: a private share checks the
  cookie once, then redirects to `/s/<id>/~<signed key>/…`, which dies with that sign-in or after SITE_TTL_S.
"""
from __future__ import annotations

import asyncio
import html
import re
import secrets
import shutil
import threading
import time
from pathlib import Path
from urllib.parse import quote, unquote

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse, Response
from pydantic import BaseModel

from .. import config, security
from ..security import require_auth
from . import filesite
from .files import _err, _inside, _mime, _root, resolve

router = APIRouter(tags=["shares"])

PAGES = (".html", ".htm")
EXTRAS = filesite.ASSETS - {"html", "htm"}          # what a shared page may take with it
SCANNED = frozenset({"html", "htm", "css", "js", "mjs", "svg"})   # read to find the files they name
SCAN_MAX_BYTES = 20 * 1024 * 1024
MAX_FILES = 500
MAX_BYTES = 200 * 1024 * 1024
_ID = re.compile(r"[A-Za-z0-9_-]{16,40}")
_QUOTED = re.compile(r"""["'(]([^"'()<>\n\r]{1,300})["')]""")      # "my photo.png", url(a.png)
_WORDS = re.compile(r"""[\s"'()<>=,;`{}\[\]]+""")                  # srcset="a.png 1x, b.png 2x", url(a.png)
_DATA = re.compile(r"""data:[^"'()\s]+""")
_lock = threading.Lock()


# ---- storage -------------------------------------------------------------------------------
def _home() -> Path:
    return config.state_dir("shares")


def _meta(sid: str) -> dict | None:
    if not _ID.fullmatch(sid):
        return None
    meta = config.read_json(_home() / sid / "share.json")
    return meta if isinstance(meta, dict) and meta.get("id") == sid else None


def _all() -> list[dict]:
    found = (_meta(d.name) for d in _home().iterdir() if d.is_dir())
    return sorted((m for m in found if m), key=lambda m: m.get("created", 0), reverse=True)


def _copy_dir(meta: dict) -> Path:
    return (_home() / meta["id"] / str(meta["dir"])).resolve()


# ---- what goes into the copy ---------------------------------------------------------------
def _named(text: str) -> set[str]:
    """Every word or quoted string of a page / stylesheet / script that looks like a relative file of EXTRAS."""
    text = _DATA.sub(" ", text)
    out = set()
    for raw in [*_QUOTED.findall(text), *_WORDS.split(text)]:
        ref = raw.strip().split("?")[0].split("#")[0]
        if not ref or len(ref) > 300 or "://" in ref or ref.startswith(("/", "data:", "mailto:")):
            continue
        ref = unquote(ref)
        if ref.rpartition(".")[2].lower() in EXTRAS and "\x00" not in ref:
            out.add(ref)
    return out


def _allowed(p: Path, base: Path, root: Path) -> bool:
    try:
        if not p.is_file() or not _inside(p, base) or not _inside(p, root) or filesite._hidden(p.relative_to(base)):
            return False
    except (OSError, ValueError):
        return False
    ext = p.suffix.lower().lstrip(".")
    if "attachments" in p.relative_to(base).parts:        # a topic's uploads: pictures and media only, as previews
        return ext in filesite.MEDIA
    return ext in EXTRAS


def _collect(page: Path) -> list[Path]:
    """The page, then the files of its folder it names, followed through stylesheets and scripts."""
    base, root = page.parent.resolve(), _root()
    found, todo, total = [page], [page], page.stat().st_size
    seen = {page}
    while todo:
        src = todo.pop()
        if src.suffix.lower().lstrip(".") not in SCANNED or src.stat().st_size > SCAN_MAX_BYTES:
            continue
        for ref in sorted(_named(src.read_text(encoding="utf-8", errors="replace"))):
            for folder in dict.fromkeys((src.parent, base)):   # a script's paths are read from the page's folder
                try:
                    p = (folder / ref).resolve()
                except (OSError, RuntimeError, ValueError):
                    continue
                if p in seen or not _allowed(p, base, root):
                    continue
                seen.add(p)
                total += p.stat().st_size
                if len(found) >= MAX_FILES or total > MAX_BYTES:
                    raise _err(413, "too_large", "This page takes too many files with it to be shared")
                found.append(p)
                todo.append(p)
    return found


def _snapshot(page: Path, sid: str) -> tuple[str, dict[str, list[int]]]:
    """Copies the page and its files into a new folder of the share -> (folder name, {relative path: [mtime, size]})."""
    base = page.parent.resolve()
    sources = _collect(page)
    name = f"v{time.time_ns()}"
    dest = _home() / sid / name
    files: dict[str, list[int]] = {}
    for p in sources:
        rel = p.relative_to(base)
        st = p.stat()
        (dest / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(p, dest / rel)
        files[rel.as_posix()] = [st.st_mtime_ns, st.st_size]
    return name, files


def _view(meta: dict) -> dict:
    src = Path(meta["path"])
    exists = src.is_file()
    stale = False
    for rel, (mtime, size) in (meta.get("files") or {}).items() if exists else ():
        try:
            st = (src.parent / rel).stat()
        except OSError:
            stale = True
            break
        if st.st_mtime_ns != mtime or st.st_size != size:
            stale = True
            break
    return {"id": meta["id"], "path": meta["path"], "name": src.name, "public": bool(meta.get("public")),
            "url": f"/s/{meta['id']}", "created": meta.get("created"), "updated": meta.get("updated"),
            "exists": exists, "stale": stale}


def _save(page: Path, public: bool, refresh: bool) -> dict:
    with _lock:
        meta = next((m for m in _all() if m["path"] == str(page)), None)
        now = time.time()
        new = meta is None
        if meta is None:
            sid = secrets.token_urlsafe(16)
            meta = {"id": sid, "path": str(page), "created": now}
            (_home() / sid).mkdir(mode=0o700)
        old = meta.get("dir")
        if new or refresh:
            try:
                meta["dir"], meta["files"] = _snapshot(page, meta["id"])
            except BaseException:
                if new:
                    shutil.rmtree(_home() / meta["id"], ignore_errors=True)
                raise
            meta["updated"] = now
        meta["public"] = public
        config.write_json(_home() / meta["id"] / "share.json", meta)
        if old and old != meta["dir"]:
            shutil.rmtree(_home() / meta["id"] / old, ignore_errors=True)
        return _view(meta)


# ---- managing (signed in) ------------------------------------------------------------------
class ShareIn(BaseModel):
    path: str
    public: bool = False
    refresh: bool = False                            # copy the page again, the link stays the same


@router.get("/api/shares", dependencies=[Depends(require_auth)])
async def list_shares():
    return {"shares": await asyncio.to_thread(lambda: [_view(m) for m in _all()])}


@router.post("/api/shares", dependencies=[Depends(require_auth)])
async def save_share(body: ShareIn):
    p = resolve(body.path)
    if not await asyncio.to_thread(p.is_file):
        raise _err(404, "not_found", "File not found")
    if p.suffix.lower() not in PAGES:
        raise _err(415, "unsupported", "Only an HTML page can be shared")
    if filesite._hidden(p.relative_to(_root())) or filesite._received(p):
        raise _err(403, "forbidden", "Hidden files and files received from someone else are not shared")
    return await asyncio.to_thread(_save, p, body.public, body.refresh)


@router.delete("/api/shares/{sid}", dependencies=[Depends(require_auth)])
async def delete_share(sid: str):
    if _meta(sid) is None:
        raise _err(404, "not_found", "No such share")
    with _lock:
        await asyncio.to_thread(shutil.rmtree, _home() / sid, True)
    return {"ok": True}


# ---- visiting ------------------------------------------------------------------------------
# (title, private page, gone page, button) in the interface's languages
TEXTS = {
    "en": ("Private page", "Sign in to Osiris, then open this link again.", "This link no longer exists.", "Open Osiris"),
    "fr": ("Page privée", "Connectez-vous à Osiris, puis rouvrez ce lien.", "Ce lien n’existe plus.", "Ouvrir Osiris"),
    "de": ("Private Seite", "Melde dich bei Osiris an und öffne den Link erneut.", "Diesen Link gibt es nicht mehr.",
           "Osiris öffnen"),
    "es": ("Página privada", "Inicia sesión en Osiris y vuelve a abrir este enlace.", "Este enlace ya no existe.",
           "Abrir Osiris"),
    "it": ("Pagina privata", "Accedi a Osiris, poi riapri questo link.", "Questo link non esiste più.", "Apri Osiris"),
    "ja": ("非公開ページ", "Osiris にサインインしてから、このリンクを開き直してください。", "このリンクは存在しません。",
           "Osiris を開く"),
    "pt": ("Página privada", "Entre no Osiris e abra este link novamente.", "Este link já não existe.", "Abrir o Osiris"),
    "zh": ("私密页面", "请先登录 Osiris，然后重新打开此链接。", "此链接已不存在。", "打开 Osiris"),
}
_NOTICE_HEADERS = {"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
                   "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex"}


def _notice(request: Request, status: int, gone: bool = False, retry: str | None = None) -> HTMLResponse:
    """The small page shown instead of a share. `retry`: load it again from this server first - the session cookie
    is SameSite=Strict, so a link followed from another site arrives without it."""
    lang = request.headers.get("accept-language", "")[:2].lower()
    title, private, missing, button = TEXTS.get(lang, TEXTS["en"])
    refresh = f'<meta http-equiv="refresh" content="0;url={html.escape(retry)}">' if retry else ""
    body = "" if retry else (f"<p>{html.escape(missing if gone else private)}</p><a href=\"/\">{html.escape(button)}</a>")
    page = (f'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'{refresh}<title>{html.escape(title)}</title>'
            "<style>body{font:16px/1.5 -apple-system,system-ui,sans-serif;display:grid;place-content:center;"
            "min-height:90vh;margin:0;padding:24px;text-align:center;background:#f4f4f9;color:#1f2436}"
            "a{display:inline-block;padding:10px 20px;border-radius:12px;background:#3a6df0;color:#fff;"
            f"text-decoration:none;justify-self:center}}</style>{body}")
    return HTMLResponse(page, status_code=status, headers=_NOTICE_HEADERS)


def _private_url(request: Request, meta: dict, rel: str) -> str:
    cookie = request.cookies.get(security.COOKIE) or ""
    key = filesite.make_token(_copy_dir(meta), session=security.session_id(cookie), device=security.device_id(cookie))
    return f"/s/{meta['id']}/~{key}/{quote(rel)}"


@router.get("/s/{sid}", include_in_schema=False)
async def visit(sid: str, request: Request):
    meta = _meta(sid)
    if meta is None:
        return _notice(request, 404, gone=True)
    name = Path(meta["path"]).name
    if meta.get("public"):
        url = f"/s/{sid}/{quote(name)}"
    elif security.is_authenticated(request):
        url = _private_url(request, meta, name)
    elif request.query_params.get("r") != "1":
        return _notice(request, 200, retry=f"/s/{sid}?r=1")
    else:
        return _notice(request, 401)
    return RedirectResponse(url, status_code=302, headers={"Cache-Control": "no-store"})


@router.get("/s/{sid}/{rel:path}", include_in_schema=False)
async def visit_file(sid: str, rel: str, request: Request):
    meta = _meta(sid)
    if meta is None:
        return _notice(request, 404, gone=True)
    if not rel:
        return await visit(sid, request)
    key = None
    if rel.startswith("~") and "/" in rel:
        key, _, rel = rel[1:].partition("/")
    # a script loaded by the interface's own pages would run with its rights (see filesite.site)
    if request.headers.get("sec-fetch-site") == "same-origin" and request.headers.get("sec-fetch-dest") in filesite._RUNS:
        raise _err(403, "forbidden", "A shared page's scripts run in its sandboxed page only")
    copy = _copy_dir(meta)
    if not meta.get("public"):
        tok = filesite.read_token(key) if key else None
        if tok is None or tok[0] != copy:
            if request.headers.get("sec-fetch-dest") in (None, "document"):
                if security.is_authenticated(request):
                    return RedirectResponse(_private_url(request, meta, rel), status_code=302,
                                            headers={"Cache-Control": "no-store"})
                return await visit(sid, request)
            raise _err(403, "forbidden", "This page is private")
    if "\x00" in rel:
        return _notice(request, 404, gone=True)
    try:
        p = (copy / rel).resolve()
        found = _inside(p, copy) and p.is_file()
    except (OSError, RuntimeError):
        found = False
    if not found:
        return _notice(request, 404, gone=True)
    headers = {"Content-Security-Policy": filesite.SANDBOX, "X-Content-Type-Options": "nosniff",
               "Cache-Control": "private, no-cache", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
               "Vary": "Sec-Fetch-Dest"}
    if p.suffix.lower() in PAGES and request.headers.get("sec-fetch-dest") == "document":
        page = filesite._appended(p, filesite.BACK_BRIDGE)
        if page is not None:
            return Response(page, media_type="text/html; charset=utf-8", headers=headers)
    return FileResponse(p, media_type=_mime(p), headers=headers)
