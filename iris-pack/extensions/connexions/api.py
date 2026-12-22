"""Connexions d'Iris : tout ce qui donne du contexte à Iris, branché ou à brancher, au même endroit.

Aussi deux petits services pour l'interface d'Iris (barre latérale, page d'un projet) :
- GET status            -> {"daylist": bool, "daylist_url": str}  (Listes / Agenda grisés sans Daylist)
- GET notes?project=X   -> les notes et documents du dossier d'un projet
- GET tree?project=X&dir=a/b -> un dossier du projet (Iris + Harness fusionnés)
- GET archives          -> {"projects": [noms]}  (projets archivés : cachés de la barre, listés dans Archives)
- POST archive {project, archived} -> la même liste, mise à jour
- POST logo {project, action: upload|generate|remove, data?, type?, idea?} -> {ok, logo}  (le logo d'un PROJET, jamais
  celui d'Iris ; « generate » dessine un SVG par un appel direct au modèle, sans ouvrir de conversation)
Les sources elles-mêmes (catalogue, interrupteurs) restent dans /root/contexte/bin/contexte_lib.py.
"""
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, os.environ.get("CONTEXTE_BIN", "/root/contexte/bin"))
import contexte_lib as C  # noqa: E402

DOC_EXT = {".md", ".txt", ".pdf", ".docx", ".doc", ".odt", ".html", ".csv", ".xlsx", ".pptx", ".key", ".pages", ".rtf"}
SKIP_DIRS = {"node_modules", ".git", "__pycache__", "agents", ".venv", "dist", "build"}
NOTES_MAX = 400


def _daylist() -> dict:
    try:
        import daylist_lib as DL
        return DL.status()
    except Exception:  # noqa: BLE001 - la barre ne doit jamais tomber à cause de Daylist
        return {"connected": False}


def _mail_accounts() -> list[dict]:
    state = os.environ.get("MAXXING_STATE", "/var/lib/iris")
    try:
        d = json.loads((Path(state) / "mail" / "accounts.json").read_text())
    except (OSError, ValueError):
        return []
    acc = d.get("accounts", d) if isinstance(d, dict) else d
    return [a for a in acc if isinstance(a, dict)] if isinstance(acc, list) else []


def _mcp_servers() -> list[str]:
    """Les serveurs MCP d'Iris (outils branchés pour toutes les sessions)."""
    names: list[str] = []
    for f in (Path("/root/.claude-iris/.claude.json"), Path("/root/.claude-iris/settings.json")):
        try:
            d = json.loads(f.read_text())
        except (OSError, ValueError):
            continue
        names += list((d.get("mcpServers") or {}).keys())
    return sorted(set(n for n in names if n not in ("harness-devices", "maxxing-browser", "maxxing-approval")))


def connexions() -> dict:
    src = {s["id"]: s for s in C.sources()}
    dl = src.get("daylist", {})
    ob = src.get("obsidian", {})
    mails = _mail_accounts()
    out = [
        {"id": "obsidian", "name": "Second cerveau", "group": "Organisation", "icon": "brain", "color": "#8e4ec6",
         "desc": "Le coffre Obsidian IRIS, lu en direct sur le Mac par Harness Link, sans copie. Jamais le dossier Coffre/.",
         "state": ("on" if ob.get("online") else "offline") if ob.get("device") else "off",
         "detail": (ob.get("device") or "") if ob.get("device") else "Ouvre Harness Link sur le Mac, relié à Iris.",
         "toggle": True, "enabled": ob.get("on", False)},
        {"id": "mail", "name": "Boîte mail", "group": "Échanges", "icon": "mail", "color": "#0090ff",
         "desc": "Tes e-mails : Iris les lit, les trie et prépare des réponses (rien n'est envoyé sans toi).",
         "state": "on" if mails else "off", "detail": ", ".join(a.get("address") or a.get("email") or a.get("name") or "" for a in mails),
         "link": "/mail", "toggle": False},
        {"id": "granola", "name": "Réunions (Granola)", "group": "Échanges", "icon": "mic", "color": "#e5484d",
         "desc": "Les notes et transcriptions de tes réunions et appels.", "state": "soon", "toggle": False},
        {"id": "conversations", "name": "Conversations avec les IA", "group": "Mémoire", "icon": "messages-square", "color": "#12a594",
         "desc": src.get("conversations", {}).get("desc", ""), "state": "on" if src.get("conversations", {}).get("on") else "paused",
         "detail": f"{src.get('conversations', {}).get('files', 0)} conversations", "toggle": True,
         "enabled": src.get("conversations", {}).get("on", False)},
        {"id": "harness", "name": "Mémoires Harness Maxxing", "group": "Mémoire", "icon": "database", "color": "#6e56cf",
         "desc": src.get("harness", {}).get("desc", ""), "state": "on" if src.get("harness", {}).get("on") else "paused",
         "detail": f"{src.get('harness', {}).get('facts', 0)} faits", "toggle": True, "enabled": src.get("harness", {}).get("on", False)},
        {"id": "iris", "name": "Mémoires d'Iris", "group": "Mémoire", "icon": "sparkles", "color": "#3a6df0",
         "desc": src.get("iris", {}).get("desc", ""), "state": "on" if src.get("iris", {}).get("on") else "paused",
         "detail": f"{src.get('iris', {}).get('facts', 0)} faits", "toggle": True, "enabled": src.get("iris", {}).get("on", False)},
    ]
    mcp = _mcp_servers()
    if mcp:
        out.append({"id": "mcp", "name": "Outils branchés (MCP)", "group": "Outils", "icon": "plug", "color": "#30a46c",
                    "desc": "Les services que les sessions d'Iris peuvent utiliser.", "state": "on", "detail": ", ".join(mcp),
                    "link": "/settings/mcp", "toggle": False})
    return {"connexions": out}


HARNESS_WS = "/root/maxxing"   # le même projet côté Harness Maxxing : ses notes comptent aussi


def _scan(root: Path, origin: str, items: list) -> None:
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith(".") and d not in SKIP_DIRS)
        rel_dir = os.path.relpath(dirpath, root)
        for f in filenames:
            p = Path(dirpath) / f
            if f.startswith(".") or p.suffix.lower() not in DOC_EXT:
                continue
            if f in ("CLAUDE.md", "memory.md", "memory-archive.md"):
                continue   # consignes et mémoire : épinglées à part (racine) ou lues par Iris (sujets)
            try:
                st = p.stat()
            except OSError:
                continue
            parts = [] if rel_dir == "." else rel_dir.split(os.sep)
            if parts[:1] == ["topics"]:   # « topics/exploration/attachments/2026-12 » -> « exploration / pièces jointes »
                parts = parts[1:]
            folder = " / ".join("pièces jointes" if x == "attachments" else x for x in parts if not x[:4].isdigit())
            items.append({"path": str(p), "name": p.stem if p.suffix.lower() == ".md" else p.name, "ext": p.suffix.lower()[1:],
                          "folder": folder, "origin": origin, "mtime": st.st_mtime})


def notes(ws: str, project: str) -> dict:
    if not project or "/" in project or project.startswith("."):
        return {"error": "bad_project", "message": "Projet inconnu."}
    roots = [(Path(ws) / "projects" / project, "iris")]
    if Path(HARNESS_WS).resolve() != Path(ws).resolve():
        roots.append((Path(HARNESS_WS) / "projects" / project, "harness"))
    roots = [(r, o) for r, o in roots if r.is_dir()]
    if not roots:
        return {"error": "not_found", "message": "Projet introuvable."}
    pinned, items = [], []
    for root, origin in roots:
        for name, label in (("CLAUDE.md", "À propos du projet"), ("memory.md", "Ce qu'Iris retient")):
            f = root / name
            if f.is_file() and f.stat().st_size > 40:
                lab = label if origin == "iris" else label.replace("Ce qu'Iris retient", "Ce que Harness retient").replace("À propos du projet", "À propos (Harness)")
                pinned.append({"path": str(f), "name": lab, "mtime": f.stat().st_mtime})
        _scan(root, origin, items)
    items.sort(key=lambda x: -x["mtime"])
    return {"pinned": pinned, "items": items[:NOTES_MAX], "total": len(items)}


TREE_SKIP = {"node_modules", ".git", "__pycache__", ".venv", "venv", ".next", ".cache", ".turbo"}
TREE_MAX = 800


def tree(ws: str, project: str, rel: str) -> dict:
    """Un dossier du projet, vu comme un seul dossier : celui d'Iris et celui du même projet côté Harness fusionnés
    (mêmes chemins relatifs). Dossiers d'abord ; caches et dépendances (node_modules, .git...) masqués."""
    if not project or "/" in project or project.startswith("."):
        return {"error": "bad_project", "message": "Projet inconnu."}
    parts = [x for x in (rel or "").split("/") if x and x != "."]
    if any(x == ".." or x.startswith(".") for x in parts):
        return {"error": "bad_path", "message": "Chemin refusé."}
    bases = [Path(ws) / "projects" / project]
    if Path(HARNESS_WS).resolve() != Path(ws).resolve():
        bases.append(Path(HARNESS_WS) / "projects" / project)
    dirs = [b.joinpath(*parts) for b in bases if b.joinpath(*parts).is_dir()]
    if not dirs:
        return {"error": "not_found", "message": "Dossier introuvable."}
    seen: dict = {}
    for d in dirs:
        try:
            it = list(os.scandir(d))
        except OSError:
            continue
        for e in it:
            if e.name.startswith(".") or e.name in TREE_SKIP or e.name in seen:
                continue
            try:
                isdir = e.is_dir()
                st = e.stat()
            except OSError:
                continue
            seen[e.name] = {"name": e.name, "dir": isdir, "path": e.path, "size": 0 if isdir else st.st_size, "mtime": st.st_mtime}
    entries = sorted(seen.values(), key=lambda x: (not x["dir"], x["name"].lower()))
    return {"dir": "/".join(parts), "entries": entries[:TREE_MAX], "total": len(entries), "roots": [str(b) for b in bases if b.is_dir()]}


CTX = Path("/root/contexte")
# Les notes rangées derrière chaque page : (titre du groupe, motifs sous /root/contexte, plus récent d'abord ?)
SCOPES = {
    "contexte": [
        ("Moi", ["moi.md", "casquettes.md"], False),
        ("Ma carte", ["profil/portrait.md", "profil/noyau.md", "profil/carte.md", "profil/a-explorer.md"], False),
        ("Mes listes", ["listes/*.md"], False),
        ("Passes d'Iris", ["profil/passes/*.md"], True),
        ("Atelier d'Iris", ["skills/carte-integrale/*.md"], False),
    ],
    "connexions": [
        ("Comment c'est branché", ["README.md", "profil/README.md", "/root/iris-workspace/CLAUDE.md"], False),
        ("Ce qu'Iris a lu", ["profil/coffre-lu.md"], False),
    ],
}
NICE = {"moi.md": "Qui je suis", "casquettes.md": "Mes casquettes", "portrait.md": "Mon portrait", "noyau.md": "Le noyau (ce qu'Iris sait pour sûr)",
        "carte.md": "La carte intégrale", "a-explorer.md": "À explorer", "coffre-lu.md": "Notes du coffre déjà lues",
        "SKILL.md": "La méthode", "JOURNAL.md": "Journal de l'atelier", "atelier.md": "L'atelier", "tests.md": "Les tests", "cadre.md": "Le cadre"}


def scope_notes(scope: str) -> dict:
    groups = []
    for title, pats, newest in SCOPES.get(scope, []):
        files: list[Path] = []
        for pat in pats:
            base = Path("/") if pat.startswith("/") else CTX
            files += sorted(base.glob(pat.lstrip("/")))
        files = [f for f in dict.fromkeys(files) if f.is_file()]
        if newest:
            files.sort(key=lambda f: -f.stat().st_mtime)
        items = []
        for f in files:
            name = NICE.get(f.name) or f.stem
            if f.name == "README.md":
                name = "Le dossier Contexte" if f.parent == CTX else "Le dossier de la carte"
            if f.name == "CLAUDE.md":
                name = "Consignes des sessions d'Iris"
            items.append({"path": str(f), "name": name, "mtime": f.stat().st_mtime})
        if items:
            groups.append({"title": title, "items": items})
    return {"groups": groups, "total": sum(len(g["items"]) for g in groups)}


REFORMULER = (
    "Tu reformules un message qu'une personne s'apprête à envoyer à son assistant IA, souvent dicté à la voix. "
    "Rends-le plus clair sans rien changer au fond : mêmes demandes, mêmes détails, mêmes noms, même intention, même ton "
    "et même langue (le tutoiement reste). Corrige les fautes, les répétitions et les erreurs de dictée évidentes, "
    "remets les idées dans un ordre logique ; si le message contient plusieurs demandes, tu peux les séparer en lignes "
    "courtes. N'ajoute aucune information, ne retire rien d'important, ne réponds pas au message et n'exécute rien. "
    "Renvoie uniquement le message reformulé, sans guillemets, sans titre, sans commentaire."
)


def reformuler(text: str) -> dict:
    """The composer's « Reformuler » button: the message, clearer, the substance untouched (small model, no tools)."""
    text = (text or "").strip()
    if not text:
        return {"error": "empty", "message": "Rien à reformuler."}
    if len(text) > 8000:
        return {"error": "too_long", "message": "Message trop long pour être reformulé."}
    from maxxing import engines
    r = engines.quick(f"Message à reformuler :\n\n{text}", system=REFORMULER, timeout=60)
    out = (r.get("text") or "").strip().strip('"«»“”').strip()
    if not r.get("ok") or not out:
        return {"error": "failed", "message": r.get("error") or "La reformulation n'a pas répondu."}
    return {"text": out}


ARCHIVES = Path(__file__).with_name("archives.json")


def _archived() -> list[str]:
    try:
        return [str(x) for x in json.loads(ARCHIVES.read_text()).get("projects", [])]
    except (OSError, ValueError, AttributeError):
        return []


def archive(project: str, on: bool) -> dict:
    if not project or "/" in project or project.startswith("."):
        return {"error": "bad_project", "message": "Projet inconnu."}
    names = [n for n in _archived() if n != project] + ([project] if on else [])
    tmp = ARCHIVES.with_suffix(".tmp")
    tmp.write_text(json.dumps({"projects": names}, ensure_ascii=False, indent=1))
    os.replace(tmp, ARCHIVES)
    return {"projects": names}


LOGO_MAX = 3 * 1024 * 1024
LOGO_SYSTEM = """Tu dessines des icônes d'application. Tu réponds UNIQUEMENT par le code d'un fichier SVG complet,
de <svg à </svg>, sans texte autour ni bloc de code."""


def _project_dir(ws: str, project: str) -> Path | None:
    if not project or "/" in project or project.startswith(".") or ".." in project:
        return None
    d = Path(ws) / "projects" / project
    return d if d.is_dir() else None


def _about(ws: str, project: str) -> str:
    """What the project is about: the start of its CLAUDE.md (Iris workspace, then Harness's)."""
    out = []
    for root in (Path(ws), Path(HARNESS_WS)):
        f = root / "projects" / project / "CLAUDE.md"
        try:
            out.append(f.read_text(errors="replace")[:1500])
        except OSError:
            pass
    return "\n---\n".join(out)[:2500]


def _clean_logos(d: Path) -> None:
    for n in ("logo.svg", "logo.png"):
        try:
            (d / n).unlink()
        except OSError:
            pass


def _valid_svg(text: str) -> str | None:
    import re
    import xml.etree.ElementTree as ET
    m = re.search(r"<svg[\s\S]*</svg>", text or "")
    if not m:
        return None
    svg = m.group(0)
    if re.search(r"<script|on\w+\s*=|javascript:", svg, re.I):
        return None
    try:
        ET.fromstring(svg)
    except ET.ParseError:
        return None
    if "xmlns=" not in svg.split(">", 1)[0]:
        svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"', 1)
    return svg


def logo(ws: str, project: str, body: dict) -> dict:
    import base64
    import tempfile
    d = _project_dir(ws, project)
    if not d:
        return {"error": "not_found", "message": "Projet introuvable."}
    action = str(body.get("action", ""))
    if action == "remove":
        _clean_logos(d)
        return {"ok": True}
    raw, mime = b"", str(body.get("type", ""))
    if body.get("data"):
        try:
            raw = base64.b64decode(str(body["data"]).split(",", 1)[-1])
        except ValueError:
            return {"error": "bad_image", "message": "Image illisible."}
        if len(raw) > LOGO_MAX:
            return {"error": "too_big", "message": "Image trop lourde (3 Mo au plus)."}
    if action == "upload":
        if not raw:
            return {"error": "empty", "message": "Aucune image."}
        _clean_logos(d)
        if mime == "image/svg+xml":
            svg = _valid_svg(raw.decode("utf-8", "replace"))
            if not svg:
                return {"error": "bad_svg", "message": "Ce SVG n'est pas valide."}
            (d / "logo.svg").write_text(svg)
        elif mime == "image/png":
            (d / "logo.png").write_bytes(raw)
        elif mime.startswith("image/"):
            # jpg, webp...: kept as they are, inside an SVG (Iris reads logo.svg or logo.png)
            b64 = base64.b64encode(raw).decode()
            (d / "logo.svg").write_text(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><image href="data:%s;base64,%s" '
                'width="64" height="64" preserveAspectRatio="xMidYMid slice"/></svg>' % (mime, b64))
        else:
            return {"error": "bad_type", "message": "Choisis une image (PNG, JPG, SVG, WebP)."}
        return {"ok": True}
    if action != "generate":
        return {"error": "bad_action", "message": "Action inconnue."}
    if LOGO_JOBS.get(project, {}).get("state") == "running":
        return {"ok": True, "state": "running"}
    import threading
    LOGO_JOBS[project] = {"state": "running", "message": "", "at": time.time()}
    threading.Thread(target=_generate_job, args=(ws, project, d, body, raw, mime), daemon=True).start()
    return {"ok": True, "state": "running"}


LOGO_JOBS: dict[str, dict] = {}   # project -> {state: running|done|error, message, at}; the drawing runs in the background


def _generate_job(ws, project, d, body, raw, mime):
    try:
        r = _generate(ws, project, d, body, raw, mime)
    except Exception as e:  # noqa: BLE001 - reported to the page, never lost
        r = {"error": "failed", "message": str(e)}
    LOGO_JOBS[project] = {"state": "error" if r.get("error") else "done", "message": r.get("message", ""), "at": time.time()}


def _generate(ws, project, d, body, raw, mime):
    import tempfile
    idea = str(body.get("idea", "")).strip()[:600]
    label = project.replace("-", " ").replace("_", " ").strip().capitalize()
    lines = [
        f"Dessine le logo (favicon) du PROJET « {label} ».",
        "Attention : c'est le logo de CE projet, pas celui d'Iris (l'application qui l'héberge) ni d'une autre app.",
        "Ce que le projet est (extrait de ses notes) :", _about(ws, project) or "(pas de description)",
    ]
    if idea:
        lines += ["Ce que je veux pour ce logo :", idea]
    tmp = None
    if raw and mime.startswith("image/"):
        ext = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif"}.get(mime, ".png")
        tmp = tempfile.mkdtemp(prefix="iris-logo-")
        ref = Path(tmp) / ("reference" + ext)
        ref.write_bytes(raw)
        lines += [f"Image de départ : {ref} (lis-la avec l'outil de lecture). Inspire-toi de son sujet, de ses formes et de ses couleurs, "
                  "en la simplifiant en icône."]
    lines += [
        "Règles : viewBox 0 0 64 64, un carré aux coins arrondis (rx 14) en fond plein d'une couleur franche, un pictogramme "
        "simple et centré, lisible à 16 px, 3 couleurs au plus, pas de texte (une initiale seulement si rien d'autre ne marche), "
        "pas de dégradé compliqué ni d'ombre, style icône d'app Apple sobre.",
        "Réponds uniquement par le SVG.",
    ]
    from maxxing import engines
    try:
        r = engines.quick("\n".join(lines), system=LOGO_SYSTEM, small=False, timeout=150,
                          tools=("read",) if tmp else (), add_dirs=(tmp,) if tmp else ())
    finally:
        if tmp:
            import shutil
            shutil.rmtree(tmp, ignore_errors=True)
    svg = _valid_svg(r.get("text", ""))
    if not r.get("ok") or not svg:
        return {"error": "failed", "message": r.get("error") or "Iris n'a pas réussi à dessiner le logo, réessaie."}
    _clean_logos(d)
    (d / "logo.svg").write_text(svg)
    return {"ok": True}


def handle(ctx, method, path, query, body):
    body = body or {}
    if method == "GET" and path == "status":
        d = _daylist()
        return {"daylist": bool(d.get("connected")), "daylist_url": d.get("url") or ""}
    if method == "GET" and path == "connexions":
        return connexions()
    if method == "GET" and path == "scope-notes":
        return scope_notes(str(query.get("scope", "")))
    if method == "GET" and path == "notes":
        return notes(ctx["workspace"], str(query.get("project", "")))
    if method == "GET" and path == "tree":
        return tree(ctx["workspace"], str(query.get("project", "")), str(query.get("dir", "")))
    if method == "GET" and path == "archives":
        return {"projects": _archived()}
    if method == "POST" and path == "archive":
        return archive(str(body.get("project", "")), bool(body.get("archived", True)))
    if method == "GET" and path == "logo-status":
        return LOGO_JOBS.get(str(query.get("project", "")), {"state": "idle"})
    if method == "POST" and path == "logo":
        return logo(ctx["workspace"], str(body.get("project", "")), body)
    if method == "POST" and path == "reformuler":
        return reformuler(str(body.get("text", "")))
    if method == "POST" and path == "toggle":
        sid = str(body.get("id", ""))
        if not any(s["id"] == sid and s["kind"] != "a_venir" for s in C.CATALOG):
            return {"error": "not_found", "message": "Source inconnue."}
        C.set_source(sid, bool(body.get("on")))
        return connexions()
    return {"error": "not_found", "message": f"Route inconnue : {method} {path}"}
