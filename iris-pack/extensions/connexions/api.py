"""Connexions d'Osiris : tout ce qui donne du contexte à Osiris, branché ou à brancher, au même endroit.

Aussi deux petits services pour l'interface d'Osiris (barre latérale, page d'un projet) :
- GET status            -> {"daylist": bool, "daylist_url": str}  (Listes / Agenda grisés sans Daylist)
- GET notes?project=X   -> les notes et documents du dossier d'un projet
- GET tree?project=X&dir=a/b -> un dossier du projet (Osiris + Harness fusionnés)
- GET/POST rangement    -> {folders:[{id,name,projects}], top:["f:id","p:nom"]}  (dossiers de projets, ordre)
- POST google/client {json} | connect {origin} | finish {code,state} | disconnect | forget   (moteur : /root/contexte/bin/google_lib.py)
- GET archives          -> {"projects": [noms]}  (projets archivés : cachés de la barre, listés dans Archives)
- POST archive {project, archived} -> la même liste, mise à jour
- POST logo {project, action: upload|generate|remove, data?, type?, idea?} -> {ok, logo}  (le logo d'un PROJET, jamais
  celui d'Osiris ; « generate » dessine un SVG par un appel direct au modèle, sans ouvrir de conversation)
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


def _google() -> dict:
    try:
        import google_lib as GL
        return GL.status()
    except Exception:  # noqa: BLE001 - la page ne doit jamais tomber à cause de Google
        return {"connected": False, "client": False, "services": [], "missing": []}


def google(path: str, body: dict) -> dict:
    """Connexion à Google : client (le fichier .json de Google) -> connect (page de Google) -> finish ; disconnect, forget."""
    import google_lib as GL
    try:
        if path == "google/client":
            GL.save_client(str(body.get("json", ""))[:20000])
        elif path == "google/connect":
            origin = str(body.get("origin", "")).rstrip("/")
            if not origin.startswith("https://") and not origin.startswith("http://localhost"):
                return {"error": "bad_origin", "message": "Ouvre Osiris par son adresse https : Google refuse les autres."}
            return {"url": GL.start_auth(origin + "/x/connexions")}
        elif path == "google/finish":
            GL.finish_auth(str(body.get("code", "")), str(body.get("state", "")))
        elif path == "google/disconnect":
            GL.disconnect()
        elif path == "google/forget":
            GL.forget_client()
        else:
            return {"error": "not_found", "message": "Route inconnue."}
    except GL.GoogleError as e:
        return {"error": "google", "message": str(e)}
    return connexions()


def _mail_accounts() -> list[dict]:
    state = os.environ.get("MAXXING_STATE", "/var/lib/claude-maxxing")
    try:
        d = json.loads((Path(state) / "mail" / "accounts.json").read_text())
    except (OSError, ValueError):
        return []
    acc = d.get("accounts", d) if isinstance(d, dict) else d
    return [a for a in acc if isinstance(a, dict)] if isinstance(acc, list) else []


def _mcp_servers() -> list[str]:
    """Les serveurs MCP d'Osiris (outils branchés pour toutes les sessions)."""
    names: list[str] = []
    for f in (Path("/root/.claude/.claude.json"), Path("/root/.claude/settings.json")):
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
    gg = _google()
    out = [
        {"id": "obsidian", "name": "Second cerveau", "group": "Organisation", "icon": "brain", "color": "#8e4ec6",
         "desc": "Ton coffre Obsidian, lu en direct sur ton Mac par Harness Link, sans copie. Jamais le dossier Coffre/.",
         "state": ("on" if ob.get("online") else "offline") if ob.get("device") else "off",
         "detail": (ob.get("device") or "") if ob.get("device") else "Ouvre Harness Link sur le Mac, relié à Osiris.",
         "toggle": True, "enabled": ob.get("on", False)},
        {"id": "google", "name": "Google", "group": "Organisation", "icon": "google", "color": "#ffffff",
         "desc": "Drive, Docs, Sheets, Agenda, Gmail, Contacts et Tâches, en une seule connexion. Rien n'est envoyé, partagé ni supprimé sans ton accord.",
         "state": "on" if gg["connected"] else "off", "client": gg["client"], "since": gg.get("since"),
         "detail": " · ".join(x for x in [gg.get("email") or "", "sans " + ", ".join(gg["missing"]) if gg["missing"] else ""] if x) if gg["connected"]
         else "Google a coupé l'accès : reconnecte-le." if gg.get("lost") else "", "toggle": False},
        {"id": "mail", "name": "Boîte mail", "group": "Échanges", "icon": "mail", "color": "#0090ff",
         "desc": "Tes e-mails, plusieurs boîtes possibles (Gmail compris) : Osiris les lit, les trie et prépare des réponses (rien n'est envoyé sans toi).",
         "state": "on" if mails else "off", "detail": ", ".join(a.get("address") or a.get("email") or a.get("name") or "" for a in mails),
         "link": "/mail", "toggle": False},
        {"id": "granola", "name": "Réunions (Granola)", "group": "Échanges", "icon": "mic", "color": "#e5484d",
         "desc": "Les notes et transcriptions de tes réunions et appels.", "state": "soon", "toggle": False},
        {"id": "conversations", "name": "Conversations avec les IA", "group": "Mémoire", "icon": "messages-square", "color": "#12a594",
         "desc": src.get("conversations", {}).get("desc", ""), "state": "on" if src.get("conversations", {}).get("on") else "paused",
         "detail": f"{src.get('conversations', {}).get('files', 0)} conversations", "toggle": True,
         "enabled": src.get("conversations", {}).get("on", False)},
        {"id": "harness", "name": "Mémoires de l’espace de travail", "group": "Mémoire", "icon": "database", "color": "#6e56cf",
         "desc": src.get("harness", {}).get("desc", ""), "state": "on" if src.get("harness", {}).get("on") else "paused",
         "detail": f"{src.get('harness', {}).get('facts', 0)} faits", "toggle": True, "enabled": src.get("harness", {}).get("on", False)},
        ]
    mcp = _mcp_servers()
    if mcp:
        out.append({"id": "mcp", "name": "Outils branchés (MCP)", "group": "Outils", "icon": "plug", "color": "#30a46c",
                    "desc": "Les services que les sessions d'Osiris peuvent utiliser.", "state": "on", "detail": ", ".join(mcp),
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
                continue   # consignes et mémoire : épinglées à part (racine) ou lues par Osiris (sujets)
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
        for name, label in (("CLAUDE.md", "À propos du projet"), ("memory.md", "Ce qu'Osiris retient")):
            f = root / name
            if f.is_file() and f.stat().st_size > 40:
                lab = label if origin == "iris" else label.replace("Ce qu'Osiris retient", "Ce que Harness retient").replace("À propos du projet", "À propos (Harness)")
                pinned.append({"path": str(f), "name": lab, "mtime": f.stat().st_mtime})
        _scan(root, origin, items)
    items.sort(key=lambda x: -x["mtime"])
    return {"pinned": pinned, "items": items[:NOTES_MAX], "total": len(items)}


TREE_SKIP = {"node_modules", ".git", "__pycache__", ".venv", "venv", ".next", ".cache", ".turbo"}
TREE_MAX = 800


def tree(ws: str, project: str, rel: str) -> dict:
    """Un dossier du projet, vu comme un seul dossier : celui d'Osiris et celui du même projet côté Harness fusionnés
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
        ("Passes d'Osiris", ["profil/passes/*.md"], True),
        ("Atelier d'Osiris", ["skills/carte-integrale/*.md"], False),
    ],
    "connexions": [
        ("Comment c'est branché", ["README.md", "profil/README.md", "/root/maxxing/CLAUDE.md"], False),
        ("Ce qu'Osiris a lu", ["profil/coffre-lu.md"], False),
    ],
}
NICE = {"moi.md": "Qui je suis", "casquettes.md": "Mes casquettes", "portrait.md": "Mon portrait", "noyau.md": "Le noyau (ce qu'Osiris sait pour sûr)",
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
                name = "Consignes des sessions d'Osiris"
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


# La méthode est le skill « reformuler-prompt » (une seule source, aussi utilisable en conversation) ; ceci l'adapte au
# bouton, dont la réponse remplace directement le message dans la zone de saisie.
BOUTON = (
    "\n\n## Mode bouton (prioritaire sur tout ce qui précède, format compris)\n"
    "Ta réponse remplace le message dans la zone de saisie, et il part ensuite à l'assistant de cette personne. Renvoie "
    "uniquement le message reformulé : pas de titre « Prompt reformulé », pas de citation, pas de section « À préciser » "
    "ou « Modifications », aucun commentaire. Garde la première personne et la voix de la personne. Intervention légère "
    "si le message est clair : ne transforme pas une phrase en cahier des charges, pas de rôle ajouté. Un champ entre "
    "crochets seulement si la demande est inutilisable sans lui, écrit [ainsi], sans accent grave. Aucune question, jamais : le message est la matière à "
    "reformuler, tu n'y réponds pas et tu n'exécutes rien."
)


def _consignes(ws: str) -> str:
    try:
        skill = (Path(ws) / ".claude/skills/reformuler-prompt/SKILL.md").read_text()
    except OSError:
        return REFORMULER
    return skill.split("\n---\n", 1)[-1] + BOUTON


def reformuler(text: str, ws: str = "/root/maxxing") -> dict:
    """The composer's « Reformuler » button: the message, clearer, the substance untouched (small model, no tools)."""
    text = (text or "").strip()
    if not text:
        return {"error": "empty", "message": "Rien à reformuler."}
    if len(text) > 8000:
        return {"error": "too_long", "message": "Message trop long pour être reformulé."}
    from maxxing import engines
    r = engines.quick(f"Message à reformuler :\n\n{text}", system=_consignes(ws), timeout=60)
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


# Le rangement de la barre : les dossiers de projets et l'ordre (ce navigateur ou un autre, le même partout).
RANGEMENT = Path(__file__).with_name("rangement.json")


def _rangement() -> dict:
    try:
        d = json.loads(RANGEMENT.read_text())
        return {"folders": list(d.get("folders") or []), "top": [str(x) for x in d.get("top") or []]}
    except (OSError, ValueError, AttributeError):
        return {"folders": [], "top": []}


def ranger(body: dict) -> dict:
    folders, seen = [], set()
    for f in (body.get("folders") or [])[:100]:
        fid, name = str(f.get("id", ""))[:40], str(f.get("name", "")).strip()[:80]
        if not fid or not name or fid in seen:
            continue
        seen.add(fid)
        folders.append({"id": fid, "name": name, "projects": [str(x)[:120] for x in (f.get("projects") or [])[:500]]})
    data = {"folders": folders, "top": [str(x)[:130] for x in (body.get("top") or [])[:600]]}
    tmp = RANGEMENT.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1))
    os.replace(tmp, RANGEMENT)
    return data


# Le catalogue de connecteurs (MCP distants) et les skills, pour la page Connexions.
CLAUDE_DIR = Path(os.environ.get("CLAUDE_CONFIG_DIR") or "/root/.claude")
MARCHE = "@iris-skills"


def _read(p: Path) -> dict:
    try:
        d = json.loads(p.read_text())
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def catalogue() -> dict:
    try:
        items = json.loads(Path(__file__).with_name("catalogue.json").read_text())
    except (OSError, ValueError):
        items = []
    urls, names = set(), set()
    for f in (CLAUDE_DIR / ".claude.json", CLAUDE_DIR / "settings.json"):
        for name, spec in (_read(f).get("mcpServers") or {}).items():
            names.add(name)
            urls.add(str((spec or {}).get("url", "")).rstrip("/"))
    return {"items": [{**c, "added": c["id"] in names or c["url"].rstrip("/") in urls} for c in items]}


def _skill(f: Path) -> dict:
    try:
        head = f.read_text(errors="replace")[:6000]
    except OSError:
        head = ""
    m = head.split("\n---", 1)[0] if head.startswith("---") else ""
    desc, on = [], False
    for line in m.splitlines():
        if line.startswith("description:"):
            on = True
            desc.append(line[12:].strip().lstrip(">|-").strip())
        elif on and line[:1] in (" ", "\t"):
            desc.append(line.strip())
        else:
            on = False
    text = " ".join(x for x in desc if x).strip().strip("'\"")
    return {"name": f.parent.name, "desc": text[:220], "path": str(f)}


def skills(ws: str) -> dict:
    enabled = _read(CLAUDE_DIR / "settings.json").get("enabledPlugins") or {}
    installed = _read(CLAUDE_DIR / "plugins" / "installed_plugins.json").get("plugins") or {}
    families = []
    for key, entries in installed.items():
        if not key.endswith(MARCHE) or not entries:
            continue
        root = Path(entries[0].get("installPath", ""))
        items = sorted((_skill(f) for f in root.glob("skills/**/SKILL.md")), key=lambda x: x["name"])
        families.append({"id": key[: -len(MARCHE)], "on": bool(enabled.get(key)), "skills": items})
    families.sort(key=lambda x: x["id"])
    mine = [_skill(f) for f in sorted(Path(ws).glob(".claude/skills/*/SKILL.md"))]
    base = [_skill(f) for f in sorted(CLAUDE_DIR.glob("skills/*/SKILL.md"))]
    return {"mine": mine, "base": base, "families": families}


def switch_skills(ws: str, family: str, on: bool) -> dict:
    if not any(f["id"] == family for f in skills(ws)["families"]):
        return {"error": "not_found", "message": "Famille inconnue."}
    import shutil
    import subprocess
    r = subprocess.run([shutil.which("claude") or "claude", "plugin", "enable" if on else "disable", family + MARCHE],
                       env={**os.environ, "CLAUDE_CONFIG_DIR": str(CLAUDE_DIR)}, capture_output=True, text=True, timeout=60)
    if r.returncode != 0 and "already" not in (r.stdout + r.stderr):
        return {"error": "failed", "message": (r.stderr or r.stdout).strip()[-200:]}
    return skills(ws)


def remove_skills(ws: str, family: str = "", path: str = "") -> dict:
    """Un skill (son dossier est mis de côté, récupérable) ou toute une famille (désinstallée). Ceux du harnais restent."""
    import shutil
    import subprocess
    import time
    now = skills(ws)
    if path:
        known = {s["path"] for s in now["mine"]} | {s["path"] for f in now["families"] for s in f["skills"]}
        folder = Path(path).parent
        if path not in known or folder.name == "skills":
            return {"error": "not_found", "message": "Skill inconnu."}
        dest = CLAUDE_DIR / "skills-retires" / f"{time.strftime('%Y%m%d-%H%M%S')}-{folder.name}"
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(folder), str(dest))
        return skills(ws)
    if not any(f["id"] == family for f in now["families"]):
        return {"error": "not_found", "message": "Famille inconnue."}
    r = subprocess.run([shutil.which("claude") or "claude", "plugin", "uninstall", family + MARCHE],
                       env={**os.environ, "CLAUDE_CONFIG_DIR": str(CLAUDE_DIR)}, capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        return {"error": "failed", "message": (r.stderr or r.stdout).strip()[-200:]}
    return skills(ws)


LOGO_MAX = 3 * 1024 * 1024
LOGO_SYSTEM = """Tu dessines des icônes d'application. Tu réponds UNIQUEMENT par le code d'un fichier SVG complet,
de <svg à </svg>, sans texte autour ni bloc de code."""


def _project_dir(ws: str, project: str) -> Path | None:
    if not project or "/" in project or project.startswith(".") or ".." in project:
        return None
    d = Path(ws) / "projects" / project
    return d if d.is_dir() else None


def _about(ws: str, project: str) -> str:
    """What the project is about: the start of its CLAUDE.md (Osiris workspace, then Harness's)."""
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
        "Attention : c'est le logo de CE projet, pas celui d'Osiris (l'application qui l'héberge) ni d'une autre app.",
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
        return {"error": "failed", "message": r.get("error") or "Osiris n'a pas réussi à dessiner le logo, réessaie."}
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
    if method == "GET" and path == "catalogue":
        return catalogue()
    if method == "GET" and path == "skills":
        return skills(ctx["workspace"])
    if method == "POST" and path == "skills":
        return switch_skills(ctx["workspace"], str(body.get("family", "")), bool(body.get("on")))
    if method == "POST" and path == "skills/supprimer":
        return remove_skills(ctx["workspace"], str(body.get("family", "")), str(body.get("skill", "")))
    if method == "GET" and path == "rangement":
        return _rangement()
    if method == "POST" and path == "rangement":
        return ranger(body)
    if method == "GET" and path == "archives":
        return {"projects": _archived()}
    if method == "POST" and path == "archive":
        return archive(str(body.get("project", "")), bool(body.get("archived", True)))
    if method == "GET" and path == "logo-status":
        return LOGO_JOBS.get(str(query.get("project", "")), {"state": "idle"})
    if method == "POST" and path == "logo":
        return logo(ctx["workspace"], str(body.get("project", "")), body)
    if method == "POST" and path == "reformuler":
        return reformuler(str(body.get("text", "")), ctx["workspace"])
    if method == "POST" and path.startswith("google/"):
        return google(path, body)
    if method == "POST" and path == "toggle":
        sid = str(body.get("id", ""))
        if not any(s["id"] == sid and s["kind"] != "a_venir" for s in C.CATALOG):
            return {"error": "not_found", "message": "Source inconnue."}
        C.set_source(sid, bool(body.get("on")))
        return connexions()
    return {"error": "not_found", "message": f"Route inconnue : {method} {path}"}
