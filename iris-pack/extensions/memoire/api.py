"""Mémoire : les conversations deviennent des fichiers Markdown, qu'on peut reprendre, fusionner, emporter.

Tout est du Markdown dans le workspace, donc sauvegardé, restauré sur un serveur neuf et ouvrable dans Obsidian :
  projects/<p>/topics/<t>/conversations/*.md   une conversation par fichier
  memoire/contextes/*.md                       les fusions (« super contextes »)
  memoire/importes/<source>/*.md               ce qui vient de ChatGPT ou de Claude
  memoire/historique/…                         les états successifs de chaque memory.md
  memoire/contexte-global.md                   la carte d'ensemble

  memoire/compactage.md                       le point de contrôle de chaque compactage
  projects/<p>/historique.md, fiches/         ce qui s'est passé, et les thèmes durables
  sauvegardes/<n> - <date heure>/             une copie datée de tous les projets, la plus récente en haut

En ligne de commande : python api.py brancher | archive | liste | fusion ID ID [--titre T] | importer [FICHIER] | index
                       | sauver | paquet | reporte
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import shlex
import sys
import unicodedata
import zipfile
from pathlib import Path

import maxxing
from maxxing import backup, config, crons, workspace
from maxxing.sessions import service

MSG_MAX = 20_000            # caractères d'un message gardés
FILE_MAX = 1_500_000        # caractères d'un fichier (la sauvegarde ignore au-delà de 5 Mo)
FUSION_MAX = 300_000        # caractères d'un super contexte : au-delà l'IA ne le lit plus d'un trait
INCLUDE = ["projects/**/conversations/*.md", "memoire/**/*.md", "projects/*/historique.md",
           "projects/*/fiches/**/*.md", "sauvegardes/**/*.md"]
CRON_NAME = "Mémoire : archiver les conversations"
SANS_SECTION = {"system", "jarvis", "moi"}     # projets internes : pas de section mémoire à eux


def ws() -> Path:
    return config.workspace()


def home() -> Path:
    return ws() / "memoire"


# ---- outils ------------------------------------------------------------------------------------
def slug(text: str, n: int = 48) -> str:
    s = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:n].strip("-") or "conversation"


def redact(text: str) -> str:
    """Aucune clé dans la mémoire : une seule bloquerait toute la sauvegarde."""
    data = text.encode("utf-8", "replace")
    for kind, rx in backup.LEAKS:
        data = rx.sub(f"[secret retiré : {kind}]".encode(), data)
    return data.decode("utf-8", "replace")


def clip(text: str, n: int) -> str:
    if len(text) <= n:
        return text
    cut = len(text) - n
    return f"{text[: n * 2 // 3]}\n\n[… {cut} caractères coupés …]\n\n{text[-n // 3:]}"


def write(path: Path, text: str) -> bool:
    text = redact(text)
    if path.is_symlink():
        return False
    if path.exists() and path.read_text(encoding="utf-8", errors="replace") == text:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)
    return True


def day(ts) -> str:
    try:
        return dt.datetime.fromtimestamp(float(ts)).strftime("%Y-%m-%d")
    except (TypeError, ValueError, OverflowError, OSError):
        return dt.date.today().isoformat()


def front(meta: dict) -> str:
    return "---\n" + "".join(f"{k}: {json.dumps(v, ensure_ascii=False)}\n" for k, v in meta.items()) + "---\n\n"


def read_front(path: Path) -> dict:
    out: dict = {}
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            if f.readline().strip() != "---":
                return out
            for line in f:
                if line.strip() == "---":
                    break
                k, _, v = line.partition(":")
                try:
                    out[k.strip()] = json.loads(v.strip())
                except ValueError:
                    out[k.strip()] = v.strip()
    except OSError:
        pass
    return out


def inside(rel: str) -> Path:
    """Un chemin donné par la page : un .md du workspace, rien d'autre."""
    p = (ws() / str(rel)).resolve()
    if p.suffix != ".md" or not p.is_file() or ws().resolve() not in p.parents:
        raise ValueError(f"fichier inconnu : {rel}")
    return p


def rel(p: Path) -> str:
    return p.resolve().relative_to(ws().resolve()).as_posix()


# ---- archiver ----------------------------------------------------------------------------------
def events(sid: str) -> list[dict]:
    out, offset = [], 0
    while True:
        evs, nxt = service.read_events(sid, offset)
        out += evs
        if nxt <= offset:
            return out
        offset = nxt


def turns(sid: str) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    skip = False
    for e in events(sid):
        kind = e.get("type")
        if kind == "user":
            skip = e.get("kind") in ("compact", "handoff", "seed")
            text = str(e.get("shown") or e.get("text") or "").strip()
            files = [Path(str(a)).name for a in e.get("attachments") or []]
            if files:
                text += "\n\nPièces jointes : " + ", ".join(files)
            if text and not skip:
                out.append(("Moi", text))
        elif kind == "assistant" and not skip:
            text = str(e.get("text") or "").strip()
            if text:
                if out and out[-1][0] == "IA":
                    out[-1] = ("IA", out[-1][1] + "\n\n" + text)
                else:
                    out.append(("IA", text))
    return out


def body(pairs: list[tuple[str, str]]) -> str:
    return clip("\n\n".join(f"### {who}\n\n{clip(text, MSG_MAX)}" for who, text in pairs), FILE_MAX)


def folder_of(path: str) -> Path:
    try:
        return workspace.topic_dir(path) / "conversations" if path else home() / "conversations"
    except ValueError:
        return home() / "conversations"


def archive() -> dict:
    written = 0
    for s in service.list_sessions():
        sid, path = s["id"], s.get("path") or ""
        folder = folder_of(path)
        old = next(iter(sorted(folder.glob(f"*-{sid[:8]}.md"))), None)
        stamp = round(float(s.get("updated") or 0))
        if old is not None and read_front(old).get("maj_ts") == stamp:
            continue
        try:
            pairs = turns(sid)
        except Exception as e:                      # noqa: BLE001 - une session abîmée n'arrête pas les autres
            print(f"{sid[:8]} : illisible ({type(e).__name__})", file=sys.stderr)
            continue
        if not any(w == "IA" for w, _ in pairs):
            continue
        title = str(s.get("title") or "Sans titre")
        target = old or folder / f"{day(s.get('created'))}-{slug(title)}-{sid[:8]}.md"
        head = {"source": "osiris", "session": sid, "sujet": path, "titre": title,
                "debut": day(s.get("created")), "maj": day(s.get("updated")), "maj_ts": stamp, "messages": len(pairs)}
        written += write(target, front(head) + f"# {title}\n\n" + body(pairs) + "\n")
    snaps = history()
    index()
    return {"written": written, "history": snaps}


# ---- historique des mémoires -------------------------------------------------------------------
def memories() -> list[Path]:
    root = ws()
    return [p for p in [root / "memory.md", *sorted(root.glob("projects/*/memory.md")),
                        *sorted(root.glob("projects/*/topics/*/memory.md"))] if p.is_file()]


def history() -> int:
    n = 0
    for p in memories():
        parts = [x for x in rel(p).split("/")[:-1] if x not in ("projects", "topics")]
        folder = home() / "historique" / ("--".join(parts) or "global")
        text = redact(p.read_text(encoding="utf-8", errors="replace"))
        last = next(iter(sorted(folder.glob("*.md"), reverse=True)), None)
        if last is None or last.read_text(encoding="utf-8", errors="replace") != text:
            n += write(folder / f"{dt.date.today().isoformat()}.md", text)
    return n


# ---- la carte d'ensemble -----------------------------------------------------------------------
def summary(claude_md: Path) -> str:
    try:
        lines = claude_md.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return ""
    for line in lines:
        line = line.strip()
        if line and not line.startswith(("#", "@", "-", "<!--", "|", "```")):
            return line[:240]
    return ""


def listing() -> list[dict]:
    root = ws()
    files = [*root.glob("projects/**/conversations/*.md"), *home().glob("conversations/*.md"),
             *home().glob("importes/*/*.md")]
    out = []
    for p in files:
        m = read_front(p)
        out.append({"file": rel(p), "title": m.get("titre") or p.stem, "path": m.get("sujet") or "",
                    "source": m.get("source") or "osiris", "date": m.get("maj") or "", "messages": m.get("messages") or 0,
                    "ts": m.get("maj_ts") or 0})
    return sorted(out, key=lambda c: (c["date"], c["ts"]), reverse=True)


def fusions() -> list[dict]:
    return [{"file": rel(p), "title": read_front(p).get("titre") or p.stem, "date": read_front(p).get("maj") or ""}
            for p in sorted(home().glob("contextes/*.md"), reverse=True)]


def index() -> None:
    convs, merged = listing(), fusions()
    out = ["# Contexte global", "",
           "La carte de tout ce qui est su. Lis-la pour savoir où chercher, puis n'ouvre que les fichiers utiles.",
           "", "- Qui je suis et mes règles : `memory.md`", "", "## Projets", ""]
    for name in workspace.project_names():
        base = ws() / "projects" / name
        mine = [c for c in convs if c["path"].startswith(f"projects/{name}/")]
        out.append(f"### {name}")
        if s := summary(base / "CLAUDE.md"):
            out.append(s)
        out.append(f"- Mémoire : `projects/{name}/memory.md`")
        out += [f"- {c['date']} · {c['title']} : `{c['file']}`" for c in mine[:5]]
        if len(mine) > 5:
            out.append(f"- et {len(mine) - 5} conversations plus anciennes dans les dossiers `conversations/`")
        out.append("")
    if merged:
        out += ["## Contextes fusionnés", ""] + [f"- {m['title']} : `{m['file']}`" for m in merged] + [""]
    imported = [c for c in convs if c["source"] != "osiris"]
    if imported:
        out += ["## Importé", "", f"{len(imported)} conversations dans `memoire/importes/`.", ""]
    write(home() / "contexte-global.md", "\n".join(out))


# ---- fusionner ---------------------------------------------------------------------------------
def fuse(files: list[str], title: str = "") -> str:
    paths = [inside(f) for f in dict.fromkeys(files)]
    if len(paths) < 2:
        raise ValueError("Choisis au moins deux conversations.")
    metas = [read_front(p) for p in paths]
    title = " ".join((title or "").split())[:100] or " + ".join(str(m.get("titre") or p.stem) for m, p in zip(metas, paths))[:100]
    share = FUSION_MAX // len(paths)
    out = [front({"source": "fusion", "titre": title, "maj": dt.date.today().isoformat(), "origines": [rel(p) for p in paths]}),
           f"# {title}", "", "## Synthèse", "", "_À écrire par l'IA à la première reprise : où on en est, ce qui est décidé, "
           "ce qui reste ouvert, ce qui se contredit._", "", "## Mémoires des sujets", ""]
    for topic in dict.fromkeys(str(m.get("sujet") or "") for m in metas):
        mem = ws() / topic / "memory.md"
        if topic and mem.is_file():
            out += [f"### `{topic}/memory.md`", "", clip(mem.read_text(encoding="utf-8", errors="replace"), 12_000), ""]
    out += ["## Les conversations", ""]
    for p, m in zip(paths, metas):
        text = p.read_text(encoding="utf-8", errors="replace")
        text = text.split("\n---\n", 1)[-1].strip() if text.startswith("---") else text
        text = re.sub(r"^# ", "### ", text, count=1)
        out += [f"<!-- {rel(p)} -->", clip(text, share), ""]
    target = home() / "contextes" / f"{dt.date.today().isoformat()}-{slug(title)}.md"
    n = 2
    while target.exists():
        target = target.with_name(f"{dt.date.today().isoformat()}-{slug(title)}-{n}.md")
        n += 1
    write(target, "\n".join(out))
    index()
    return rel(target)


# ---- réunir deux conversations (« Fusionner » de la barre) -------------------------------------
def absorb(src: str, dst: str) -> dict:
    """La conversation `src` rejoint `dst` : `dst` la reçoit en entier (fichier joint) et fait le point,
    puis `src` est archivée (rien n'est effacé)."""
    if src == dst:
        raise ValueError("Choisis deux conversations différentes.")
    a, b = service.get_session(src), service.get_session(dst)
    if not a or not b:
        raise ValueError("Conversation introuvable.")
    name = str(a.get("title") or "Sans titre")
    if a.get("state") == "running" or a.get("queue"):
        raise ValueError(f"« {name} » travaille encore : fusionne quand elle a fini.")
    pairs = turns(src)
    if not pairs:
        raise ValueError(f"« {name} » est vide : rien à fusionner.")
    month = folder_of(b.get("path") or "").parent / "attachments" / f"{dt.date.today():%Y-%m}"
    target = month / f"fusion-{slug(name)}-{src[:8]}.md"
    head = {"source": "osiris", "session": src, "titre": name, "sujet": a.get("path") or "", "debut": day(a.get("created"))}
    write(target, front(head) + f"# {name}\n\n" + body(pairs) + "\n")
    msg = (f"Je fusionne ici la conversation « {name} » (jointe). Lis-la en entier, elle fait désormais partie de ce fil, "
           "puis fais le point en quelques lignes : ce qu'elle apporte, ce qui se contredit, ce qui reste ouvert.")
    service.send_message(dst, msg, [str(target)])
    service.update_session(src, archived=True)
    return {"into": dst, "file": str(target)}


# ---- importer depuis ChatGPT / Claude ----------------------------------------------------------
def _chatgpt(c: dict) -> list[tuple[str, str]]:
    nodes, node, chain = c.get("mapping") or {}, c.get("current_node"), []
    while node in nodes and len(chain) < 20_000:
        chain.append(nodes[node])
        node = nodes[node].get("parent")
    out = []
    for n in reversed(chain):
        m = n.get("message") or {}
        who = {"user": "Moi", "assistant": "IA"}.get((m.get("author") or {}).get("role"))
        content = m.get("content") or {}
        if not who or content.get("content_type") not in ("text", "multimodal_text"):
            continue
        text = "\n".join(x for x in content.get("parts") or [] if isinstance(x, str)).strip()
        if text:
            out.append((who, text))
    return out


def _claude(c: dict) -> list[tuple[str, str]]:
    out = []
    for m in c.get("chat_messages") or []:
        text = str(m.get("text") or "").strip() or "\n".join(
            str(x.get("text") or "") for x in m.get("content") or [] if x.get("type") == "text").strip()
        if text:
            out.append(("Moi" if m.get("sender") == "human" else "IA", text))
    return out


def _when(v) -> str:
    if isinstance(v, (int, float)):
        return day(v)
    return str(v or "")[:10] or dt.date.today().isoformat()


def _load(path: Path) -> list:
    """conversations.json, seul ou dans le zip d'export (lu en mémoire, rien n'est décompressé sur le disque)."""
    if path.suffix == ".zip":
        with zipfile.ZipFile(path) as z:
            names = [n for n in z.namelist() if re.fullmatch(r"(.*/)?conversations(-\d+)?\.json", n)]
            if sum(z.getinfo(n).file_size for n in names) > 600_000_000:
                raise ValueError("Export trop gros (plus de 600 Mo).")
            return [c for n in names for c in json.loads(z.read(n))]
    return json.loads(path.read_bytes())


def inbox() -> Path:
    d = home() / "a-importer"
    d.mkdir(parents=True, exist_ok=True)
    return d


def import_exports(one: str = "") -> dict:
    found = [Path(one)] if one else sorted(p for p in inbox().iterdir() if p.suffix in (".zip", ".json") and not p.is_symlink())
    count, errors = 0, []
    for f in found:
        try:
            data = _load(f)
            for c in data if isinstance(data, list) else []:
                source, pairs = ("chatgpt", _chatgpt(c)) if "mapping" in c else ("claude", _claude(c))
                if not any(w == "IA" for w, _ in pairs):
                    continue
                title = str(c.get("title") or c.get("name") or "Sans titre").strip() or "Sans titre"
                cid = str(c.get("conversation_id") or c.get("id") or c.get("uuid") or slug(title))
                when = _when(c.get("update_time") or c.get("updated_at"))
                head = {"source": source, "sujet": "", "titre": title, "maj": when, "messages": len(pairs)}
                target = home() / "importes" / source / f"{_when(c.get('create_time') or c.get('created_at'))}-{slug(title)}-{slug(cid)[:8]}.md"
                count += write(target, front(head) + f"# {title}\n\n" + body(pairs) + "\n")
        except (OSError, ValueError, KeyError, TypeError, AttributeError, zipfile.BadZipFile) as e:
            errors.append(f"{f.name} : {e}")
    index()
    return {"imported": count, "files": len(found), "errors": errors}


# ---- emporter ----------------------------------------------------------------------------------
def export() -> str:
    """Un zip de Markdown, à poser dans un coffre Obsidian."""
    archive()
    root = ws()
    files = {*memories(), *root.glob("CLAUDE.md"), *root.glob("projects/*/CLAUDE.md"), *root.glob("projects/*/topics/*/CLAUDE.md"),
             *root.glob("projects/**/conversations/*.md"), *home().glob("**/*.md")}
    target = home() / "export" / "osiris-memoire.zip"
    target.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(files):
            if p.is_file() and not p.is_symlink():
                z.writestr("Memoire/" + rel(p), redact(p.read_text(encoding="utf-8", errors="replace")))
    return rel(target)


# ---- le point de contrôle avant compactage -----------------------------------------------------
def texts():
    """protocole.py, à côté de ce fichier (l'extension n'est pas un paquet Python)."""
    ns: dict = {}
    exec(compile((Path(__file__).resolve().parent / "protocole.py").read_text(encoding="utf-8"), "protocole.py", "exec"), ns)
    return ns


def state(name: str) -> dict:
    try:
        return json.loads((home() / name).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def keep(name: str, data: dict) -> None:
    write(home() / name, json.dumps(data, ensure_ascii=False, indent=1) + "\n")


def append_once(path: Path, mark: str, text: str) -> None:
    if path.is_file() and not path.is_symlink():
        old = path.read_text(encoding="utf-8")
        if mark not in old:
            write(path, old.rstrip("\n") + "\n" + text)


def wrapper() -> Path:
    """sauver.sh : le même Python et le même état que le serveur, quel que soit le terminal qui le lance."""
    pkg = Path(maxxing.__file__).resolve().parents[1]
    dirs = Path(config.state_dir("backup")).parent
    target = home() / "sauver.sh"
    write(target, "#!/bin/sh\n# écrit par l'extension Mémoire : sauver (défaut), paquet ou reporte\n"
          f"exec env -u MAXXING_SESSION PYTHONPATH={shlex.quote(str(pkg))} MAXXING_STATE={shlex.quote(str(dirs))} "
          f"{shlex.quote(sys.executable)} {shlex.quote(str(Path(__file__).resolve()))} \"${{1:-sauver}}\"\n")
    return target


def protocole() -> None:
    """Posé une fois : un fichier que tu effaces ou une section que tu retires ne reviennent pas."""
    t, done = texts(), state("protocole.json")
    sh = wrapper()
    if not done.get("fichier"):
        if not (home() / "compactage.md").exists():
            write(home() / "compactage.md", t["PROTOCOLE"].replace("{sauver}", shlex.quote(str(sh))))
        append_once(ws() / "CLAUDE.md", "## La mémoire des projets", t["BASE"])
        done["fichier"] = True
    projects = set(done.get("projets") or [])
    for name in workspace.project_names():
        if name not in projects and name not in SANS_SECTION and (ws() / "projects" / name / "CLAUDE.md").is_file():
            append_once(ws() / "projects" / name / "CLAUDE.md", "## Mémoire de ce projet", t["SECTION"])
            projects.add(name)
    keep("protocole.json", {**done, "projets": sorted(projects)})


# ---- la copie datée ----------------------------------------------------------------------------
def snapshot_files() -> dict[str, Path]:
    """Nom lisible dans la copie -> fichier d'origine : tout le contexte de tous les projets."""
    root, out = ws(), {}

    def add(name: str, p: Path) -> None:
        if p.is_file() and not p.is_symlink():
            out[name] = p

    add("Général/Contexte.md", root / "CLAUDE.md")
    add("Général/Mémoire.md", root / "memory.md")
    for project in workspace.project_names():
        base = root / "projects" / project
        add(f"{project}/Contexte.md", base / "CLAUDE.md")
        add(f"{project}/Mémoire.md", base / "memory.md")
        add(f"{project}/Historique.md", base / "historique.md")
        for p in sorted((base / "fiches").glob("**/*.md")):
            add(f"{project}/Fiches/{p.relative_to(base / 'fiches').as_posix()}", p)
        for topic in sorted((base / "topics").glob("*")):
            add(f"{project}/Sujets/{topic.name} - Contexte.md", topic / "CLAUDE.md")
            add(f"{project}/Sujets/{topic.name} - Mémoire.md", topic / "memory.md")
    return out


def last_entry(path: Path) -> str:
    try:
        parts = re.split(r"(?m)^(?=## )", path.read_text(encoding="utf-8", errors="replace"))
    except OSError:
        return ""
    return clip(next((x for x in parts if x.startswith("## ")), "").strip().replace("## ", "#### ", 1), 1200)


def number(p: Path) -> int:
    m = re.match(r"(\d{3,}) - ", p.name)
    return int(m.group(1)) if m else 0


def folders() -> list[Path]:
    """Les sauvegardes, la plus récente (le plus grand numéro) d'abord."""
    return sorted((p for p in (ws() / "sauvegardes").glob("*") if p.is_dir() and number(p)), key=number, reverse=True)


def next_name(now: dt.datetime) -> str:
    n = max((number(p) for p in folders()), default=0) + 1
    when = now.strftime("%d-%m-%Y %Hh%M")
    return f"001 - Première sauvegarde ({when})" if n == 1 else f"{n:03d} - Sauvegarde du {when}"


def milestones() -> list[str]:
    """Les jalons de tous les historiques : « projet : titre »."""
    out = []
    for p in sorted(ws().glob("projects/*/historique.md")):
        for line in p.read_text(encoding="utf-8", errors="replace").splitlines():
            if line.startswith("## ") and "Jalon" in line:
                out.append(f"{p.parent.name} : {line[3:].strip()}")
    return out


def project_of(name: str) -> str:
    return name.split("/")[0]


def snapshot() -> str:
    """sauvegardes/<numéro> - …/ quand quelque chose a bougé depuis la précédente, sinon ''."""
    before = state("sauvegarde.json")
    files = snapshot_files()
    data = {name: p.read_text(encoding="utf-8", errors="replace") for name, p in files.items()}
    marks = {name: hashlib.sha256(text.encode("utf-8", "replace")).hexdigest()[:16] for name, text in data.items()}
    old = before.get("fichiers") or {}
    changed = [n for n in marks if marks[n] != old.get(n)]
    since = before.get("depuis_ts") or 0
    convs = [c for c in listing() if c["ts"] > since and "/agents/" not in c["path"]]
    if not changed and not convs:
        return ""
    now = dt.datetime.now()
    name = next_name(now)
    folder = ws() / "sauvegardes" / name
    for target, text in data.items():
        write(folder / target, text)
    for c in convs:
        src = ws() / c["file"]
        project = c["path"].split("/")[1] if c["path"].startswith("projects/") else "Général"
        write(folder / project / "Conversations" / src.name, src.read_text(encoding="utf-8", errors="replace"))
    all_milestones = milestones()
    new_milestones = [m for m in all_milestones if m not in (before.get("jalons") or [])]
    info = {"n": number(folder), "ts": now.timestamp(), "jalons": new_milestones,
            "projets": sorted({project_of(x) for x in changed}) if old else sorted({project_of(x) for x in marks}),
            "fichiers": len(changed), "conversations": len(convs), "premiere": not old}
    write(folder / "resume.json", json.dumps(info, ensure_ascii=False, indent=1) + "\n")
    title = "Première sauvegarde" if info["n"] == 1 else f"Sauvegarde n° {info['n']}"
    out = [f"# {title} : {now.strftime('%d/%m/%Y à %Hh%M')}", ""]
    if new_milestones:
        out += ["## Jalons", ""] + [f"- {m}" for m in new_milestones] + [""]
    out += ["## Ce qui a changé depuis la précédente", ""]
    out += [f"- {x}" for x in changed] if old else ["- Première sauvegarde : tout est là."]
    if old and not changed:
        out.append("- Aucun fichier de contexte, seulement des conversations.")
    out += ["", f"{len(convs)} conversation(s) depuis la précédente, dans les dossiers `Conversations/`.", "", "## Projets", ""]
    for project in workspace.project_names():
        base = ws() / "projects" / project
        out.append(f"### {project}")
        if s := summary(base / "CLAUDE.md"):
            out.append(s)
        if entry := last_entry(base / "historique.md"):
            out += ["", entry]
        out.append("")
    write(folder / "Revue.md", "\n".join(out))
    keep("sauvegarde.json", {"fichiers": marks, "depuis_ts": max([c["ts"] for c in convs] + [since]), "jalons": all_milestones})
    return name


def saves() -> list[dict]:
    """La liste de Réglages → Mémoire : numéro, date, ce que la sauvegarde contient."""
    out = []
    for f in folders():
        try:
            info = json.loads((f / "resume.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            info = {}
        when = re.search(r"(\d{2})-(\d{2})-(\d{4}) (\d{2})h(\d{2})", f.name)
        out.append({"n": number(f), "name": f.name, "folder": str(f), "review": str(f / "Revue.md"),
                    "date": f"{when[1]}/{when[2]}/{when[3]}" if when else "", "time": f"{when[4]}h{when[5]}" if when else "",
                    "milestones": info.get("jalons") or [], "projects": info.get("projets") or [],
                    "files": info.get("fichiers"), "conversations": info.get("conversations"),
                    "first": number(f) == 1})
    return out


def pack() -> str:
    """La sauvegarde la plus récente en zip, pour la reporter dans le coffre Obsidian."""
    newest = next(iter(folders()), None)
    if newest is None:
        raise ValueError("Aucune sauvegarde pour le moment.")
    target = home() / "export" / "derniere.zip"
    target.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(newest.glob("**/*.md")):
            if not p.is_symlink():
                z.write(p, p.relative_to(newest.parent).as_posix())
    return newest.name


def save() -> dict:
    ensure()
    archive()
    name = snapshot()
    git = backup.run()
    return {"snapshot": name, "github": bool(git.get("ok")), "error": git.get("error")}


def report(r: dict) -> str:
    last = number(next(iter(folders()), Path("x")))
    first = (f"Sauvegarde n° {last} faite." if r["snapshot"] else
             f"Rien de neuf depuis la sauvegarde n° {last}." if last else "Rien à sauvegarder pour le moment.")
    return "\n".join([first, "GitHub : envoyé." if r["github"] else f"GitHub : PAS envoyé ({str(r['error'])[:300]})"])


# ---- branchements : sauvegarde et archivage de nuit --------------------------------------------
def ensure() -> dict:
    inc = list((config.load_config().get("backup") or {}).get("include") or [])
    missing = [p for p in INCLUDE if p not in inc]
    if missing:
        backup.update_settings(include=inc + missing)
    if not any(j.get("name") == CRON_NAME for j in crons._load_raw()):  # noqa: SLF001 - pas de liste publique
        state = str(Path(config.state_dir("backup")).parent)
        cmd = f"MAXXING_STATE={shlex.quote(state)} {shlex.quote(sys.executable)} {shlex.quote(str(Path(__file__).resolve()))} archive"
        crons.create_job({"name": CRON_NAME, "schedule": "10 4 * * *", "kind": "shell", "command": cmd})
    protocole()
    return {"backup": bool((config.load_config().get("backup") or {}).get("repo"))}


# ---- la page -----------------------------------------------------------------------------------
def _start(topic: str, message: str, title: str) -> str:
    try:
        workspace.topic_dir(topic)
    except ValueError:
        topic = ""
    topic = topic if topic.count("/") == 3 else "projects/general/topics/inbox"
    return service.create_session(topic, message, title=title[:100], source="web")["id"]


def _view() -> dict:
    links = ensure()
    archive()
    return {"conversations": [c for c in listing() if "/agents/" not in c["path"]][:600], "fusions": fusions(), "backup": links["backup"],
            "protocol": str(home() / "compactage.md"), "saves": str(ws() / "sauvegardes"),
            "global": str(home() / "contexte-global.md"), "inbox": str(inbox()), "root": str(ws())}


def handle(ctx, method, path, query, body):
    body = body if isinstance(body, dict) else {}
    try:
        if method == "GET" and path in ("", "etat"):
            return _view()
        if method == "GET" and path == "sauvegardes":
            ensure()
            return {"saves": saves(), "root": str(ws() / "sauvegardes"), "rule": str(home() / "compactage.md"),
                    "memory": str(ws() / "memory.md"), "projects": str(ws() / "projects")}
        if method == "POST" and path == "reprendre":
            f = inside(body.get("file", ""))
            m = read_front(f)
            title = str(m.get("titre") or f.stem)
            msg = (f"On reprend ce fil. Lis `{f}` en entier, puis la mémoire du sujet. Dis-moi en cinq lignes où on en "
                   "était et ce qui reste ouvert, puis attends ma réponse.")
            return {"session": _start(str(m.get("sujet") or ""), msg, title)}
        if method == "POST" and path == "fusionner":
            files = [str(f) for f in body.get("files") or []][:8]
            target = fuse(files, str(body.get("title") or ""))
            m = read_front(ws() / target)
            msg = (f"Lis `{ws() / target}` en entier. Remplace le texte sous « Synthèse » par une vraie synthèse : où on en "
                   "est, ce qui est décidé, ce qui reste ouvert, ce qui se contredit. Puis résume-la moi en cinq lignes.")
            return {"file": target, "session": _start(str(read_front(inside(files[0])).get("sujet") or ""), msg, str(m.get("titre")))}
        if method == "POST" and path == "absorber":
            try:
                return absorb(str(body.get("from", "")), str(body.get("into", "")))
            except (ValueError, service.SessionError) as e:
                return 400, {"error": "invalid", "message": getattr(e, "message", None) or str(e)}
        if method == "POST" and path == "sauver":
            return save()
        if method == "POST" and path == "importer":
            return import_exports()
        if method == "POST" and path == "exporter":
            return {"file": str(ws() / export())}
    except (ValueError, service.SessionError) as e:
        return {"error": "invalid", "message": str(e)}
    return {"error": "not_found", "message": f"{method} {path}"}


def main(argv: list[str]) -> None:
    cmd, args = (argv[0] if argv else ""), argv[1:]
    if cmd == "archive":
        r = archive()
        print(f"{r['written']} conversations écrites, {r['history']} mémoires gardées dans l'historique")
    elif cmd == "liste":
        for c in listing()[:40]:
            print(f"{c['date']}  {c['title'][:60]:60}  {c['file']}")
    elif cmd == "fusion":
        title = ""
        if "--titre" in args:
            i = args.index("--titre")
            title, args = args[i + 1], args[:i] + args[i + 2:]
        print(ws() / fuse(args, title))
    elif cmd == "importer":
        print(import_exports(args[0] if args else ""))
    elif cmd == "sauver":
        print(report(save()))
    elif cmd == "reporte":             # la dernière sauvegarde vient d'être copiée dans le coffre Obsidian
        keep("report.json", {"at": dt.datetime.now().timestamp(), "folder": next((p.name for p in folders()), "")})
    elif cmd == "paquet":
        print(f"memoire/export/derniere.zip : {pack()}")
    elif cmd == "brancher":            # à l'installation : les conversations sont sauvegardées et restaurées
        ensure()
    elif cmd == "index":
        index()
        print(home() / "contexte-global.md")
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
