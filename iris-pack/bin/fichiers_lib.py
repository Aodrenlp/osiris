"""Les fichiers qui ont servi à comprendre l’utilisateur (page Contexte d'Iris), et ce que chacun a apporté.

Trois endroits :
- coffre  : une note, un canevas ou une image de son coffre Obsidian, sur son Mac. JAMAIS recopié : la page l'ouvre en direct
            quand le Mac est relié (aperçu effacé au bout d'une heure), sinon par un lien Obsidian ;
- importe : un fichier qu'il a donné depuis la page, dans <contexte>/profil/fichiers/ ;
- serveur : un fichier du contexte (moi.md, casquettes.md…) ou une mémoire, là où il est.

<contexte>/profil/fichiers.json = {"fichiers": [{id, ou, chemin, titre, quoi, sert, lu, ajoute}]} ; `sert` = ids des mesures et points
qui en viennent. Ce qui a une référence (`--ref`) vers un fichier inconnu ici est listé quand même.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import re
import shutil
import time
import uuid
from pathlib import Path

import profil_lib as P

F = "fichiers.json"
EMPTY = {"fichiers": []}
IMPORTS = P.DIR / "fichiers"
APERCUS = P.ROOT / "_iris" / "apercus"
CORBEILLE = P.ROOT / "_iris" / "corbeille"
EXT = {"md", "txt", "pdf", "png", "jpg", "jpeg", "webp", "gif", "csv", "json", "docx", "canvas", "html"}
IMAGES = {"png", "jpg", "jpeg", "webp", "gif"}
MAX = 3_600_000
ANCIENNE = Path("/root/iris-tools/retires/contexte-2026-12-22/donnees/profil")
# toujours là : ce qu'Iris peut lire sur le serveur
FIXES = [(P.ROOT / "moi.md", "Moi", "Qui tu es, comment tu travailles : brouillon à relire"),
         (P.ROOT / "casquettes.md", "Casquettes", "Tes domaines de vie et tes rôles"),
         (P.DIR / "mode-emploi.md", "Mon mode d'emploi", "Ce qu'Iris lit avant de te parler"),
         (Path("/root/maxxing/memory.md"), "Mémoire de Harness", "Tes préférences et tes règles, notées au fil des conversations"),
         (ANCIENNE / "portrait.md", "Ancien portrait", "Déductions d'Iris d'avant la remise à zéro du 22 décembre"),
         (ANCIENNE / "noyau.md", "Ancien noyau", "Le résumé de cet ancien portrait")]
BRUTES = [("mesures.json", "Mesures de tests"), ("lentilles.json", "Phrases du portrait"), ("alignement.json", "Places sur les axes, questions"),
          ("jeux.json", "Réponses aux jeux et réactions"), ("synthese.json", "Toutes les versions de la synthèse"), ("chronologie.json", "Chronologie")]


def _ext(p: str) -> str:
    return p.rsplit(".", 1)[-1].lower() if "." in p.rsplit("/", 1)[-1] else ""


def _nom(p: str) -> str:
    n = p.rstrip("/").rsplit("/", 1)[-1]
    return re.sub(r"\.(md|canvas)$", "", n)


def lire() -> list[dict]:
    return P._read(F, EMPTY)["fichiers"]


def depuis_ref(ref: str) -> tuple[str, str] | None:
    """La référence d'une mesure ou d'un point -> (où, chemin), si elle désigne un fichier précis."""
    r = (ref or "").strip()
    m = re.match(r"coffre\s*:\s*(.+?\.(?:md|canvas|png|jpe?g|webp|pdf))(?=$|[\s,;)#])", r, re.I)
    if m:
        return "coffre", m.group(1).strip()
    m = re.match(r"(/root/\S.*?\.(?:md|txt|pdf|png|jpe?g|webp|csv|json|docx|canvas))(?=$|[\s,;)#])", r, re.I)
    if m:
        return ("importe" if str(IMPORTS) in m.group(1) else "serveur"), m.group(1)
    return None


def _propre(ou: str, chemin: str) -> str:
    c = chemin.strip()
    if ".." in c.split("/"):
        raise ValueError("chemin invalide")
    if ou == "coffre":
        c = c.lstrip("/")
        if c.split("/")[0].casefold() == "coffre":
            raise ValueError("le dossier Coffre/ ne se lit pas")
    return c


def noter(chemin: str, quoi: str = "", sert: list[str] | None = None, titre: str = "", lu: bool = True) -> dict:
    """Un fichier lu, avec ce qu'il a apporté. « coffre : … » ou un chemin du serveur ; relu = mis à jour, pas doublé."""
    m = re.match(r"coffre\s*:\s*(.+)$", chemin.strip())
    ou, c = ("coffre", m.group(1)) if m else ("importe" if str(IMPORTS) in chemin else "serveur", chemin)
    c = _propre(ou, c)
    if ou != "coffre" and not Path(c).is_file():
        raise ValueError(f"fichier introuvable : {c}")
    with P._lock:
        d = P._read(F, EMPTY)
        f = next((x for x in d["fichiers"] if x["ou"] == ou and x["chemin"] == c), None)
        if not f:
            f = {"id": uuid.uuid4().hex[:8], "ou": ou, "chemin": c, "titre": _nom(c), "quoi": "", "sert": [], "lu": None, "ajoute": P._now()}
            d["fichiers"].append(f)
        if titre:
            f["titre"] = titre.strip()[:120]
        if quoi:
            f["quoi"] = quoi.strip()[:300]
        f["sert"] = list(dict.fromkeys(f["sert"] + [s.strip() for s in sert or [] if s.strip()]))
        if lu:
            f["lu"] = dt.date.today().isoformat()
        P._write(F, d)
    return f


def importer(nom: str, brut: bytes) -> dict:
    nom = re.sub(r"[^\w .()'’-]", "_", (nom or "").rsplit("/", 1)[-1], flags=re.U).strip(" .")[:100]
    if _ext(nom) not in EXT:
        raise ValueError("Ce type de fichier ne se lit pas ici. Essaie une note (md, txt), un PDF ou une image.")
    if not brut:
        raise ValueError("Ce fichier est vide.")
    if len(brut) > MAX:
        raise ValueError("Ce fichier est trop lourd (3,5 Mo au plus).")
    IMPORTS.mkdir(parents=True, exist_ok=True)
    p, i = IMPORTS / nom, 2
    while p.exists():
        if p.read_bytes() == brut:
            break
        p = IMPORTS / f"{nom.rsplit('.', 1)[0]} ({i}).{_ext(nom)}"
        i += 1
    p.write_bytes(brut)
    return noter(str(p), lu=False)


def retirer(fid: str) -> None:
    """Retire un fichier de la liste ; un fichier donné ici part dans la corbeille du contexte, les autres ne bougent pas."""
    with P._lock:
        d = P._read(F, EMPTY)
        f = next((x for x in d["fichiers"] if x["id"] == fid), None)
        if not f:
            raise ValueError("fichier introuvable")
        if f["ou"] == "importe" and Path(f["chemin"]).is_file():
            CORBEILLE.mkdir(parents=True, exist_ok=True)
            shutil.move(f["chemin"], CORBEILLE / f"{int(time.time())}-{Path(f['chemin']).name}")
        d["fichiers"] = [x for x in d["fichiers"] if x["id"] != fid]
        P._write(F, d)


def _hid(ou: str, chemin: str) -> str:
    return "r" + hashlib.sha1(f"{ou}:{chemin}".encode()).hexdigest()[:9]


def liste(elements: list[dict]) -> list[dict]:
    """Tous les fichiers, avec ce qu'ils ont donné. elements = [{id, titre, ref}] (mesures, points, moments)."""
    fs = {(f["ou"], f["chemin"]): {**f, "apporte": []} for f in lire()}
    noms = {e["id"]: e["titre"] for e in elements}
    for e in elements:
        r = depuis_ref(e.get("ref", ""))
        if not r:
            continue
        if r not in fs:
            fs[r] = {"id": _hid(*r), "ou": r[0], "chemin": r[1], "titre": _nom(r[1]), "quoi": "", "sert": [], "lu": (e.get("ajoute") or "")[:10] or None, "ajoute": "", "apporte": []}
        fs[r]["apporte"].append(e["id"])
    out = []
    for f in fs.values():
        ids = list(dict.fromkeys(f["apporte"] + [s for s in f["sert"] if s in noms]))
        out.append({**f, "apporte": [{"id": i, "titre": noms[i]} for i in ids]})
    connus = {f["chemin"] for f in out}
    for p, t, q in FIXES:
        if p.is_file() and str(p) not in connus:
            out.append({"id": _hid("serveur", str(p)), "ou": "serveur", "chemin": str(p), "titre": t, "quoi": q, "lu": None, "apporte": []})
    for n, t in BRUTES:
        p = P.DIR / n
        if p.is_file():
            out.append({"id": _hid("brut", str(p)), "ou": "brut", "chemin": str(p), "titre": t, "quoi": "", "lu": None, "apporte": []})
    for f in out:
        e = _ext(f["chemin"])
        f["type"] = "image" if e in IMAGES else "canevas" if e == "canvas" else e or "fichier"
    out.sort(key=lambda f: (-len(f["apporte"]), f["titre"].casefold()))
    return out


# ---- ouvrir ----------------------------------------------------------------------------------------

def menage(age: float = 3600) -> None:
    """Les aperçus du coffre ne restent pas sur le serveur."""
    for p in APERCUS.glob("*") if APERCUS.is_dir() else []:
        try:
            if time.time() - p.stat().st_mtime > age:
                p.unlink()
        except OSError:
            pass


def canevas_en_note(texte: str, titre: str) -> str:
    """Un canevas Obsidian (JSON) en note lisible : ses cartes de haut en bas."""
    d = json.loads(texte)
    out = [f"# {titre}", ""]
    for n in sorted((x for x in d.get("nodes", []) if x.get("type") in ("text", "file", "link")), key=lambda n: (round((n.get("y") or 0) / 200), n.get("x") or 0)):
        t = n.get("text") or (f"Fichier : {n.get('file')}" if n.get("file") else n.get("url") or "")
        t = re.sub(r"!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]", r"*(image : \1)*", t).strip()
        if t:
            out += [t, "", "---", ""]
    return "\n".join(out)


def apercu_dest(f: dict) -> Path:
    APERCUS.mkdir(parents=True, exist_ok=True)
    return APERCUS / re.sub(r"[/\\:]", "_", f["chemin"].rsplit("/", 1)[-1])


def lisible(p: Path, titre: str) -> Path:
    """Le fichier à montrer : un canevas devient une note, le reste est montré tel quel."""
    if p.suffix.lower() != ".canvas":
        return p
    APERCUS.mkdir(parents=True, exist_ok=True)
    q = APERCUS / (p.stem + ".md")
    q.write_text(canevas_en_note(p.read_text(errors="replace"), titre))
    return q
