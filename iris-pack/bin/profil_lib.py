"""Le profil de l’utilisateur (page Contexte d'Iris) : des mesures datées sur des modèles connus, six lentilles, un mode d'emploi.

Fichiers (dossier <contexte>/profil/, lisibles dans Obsidian) :
- mesures.json   : {"mesures": [Mesure]} ; une mesure = un état d'un modèle à une date (jamais écrasée : l'historique
                   des graphiques, c'est la suite des mesures d'un même modèle).
- lentilles.json : {lentille: {"resume": str, "points": [Point], "maj": iso}} ; un point = une phrase sourcée.
- chronologie.json : {"evenements": [Evenement]} ; ce qui s'est passé (test passé, résultat retrouvé, déduction, déclic).
- mode-emploi.md : une page que chaque conversation d'Iris lit pour savoir comment parler à l’utilisateur.

Source d'une information : "test" (il l'a passé), "dit" (il l'a dit), "deduit" (Iris l'a déduit, avec sa raison).
"""
from __future__ import annotations

import datetime as dt
import json
import os
import threading
import uuid
from pathlib import Path

ROOT = Path(os.environ.get("CONTEXTE_DIR", "/root/contexte"))
DIR = ROOT / "profil"
_lock = threading.Lock()

SOURCES = ("test", "dit", "deduit")

LENTILLES = {
    "personnalite": {"titre": "Personnalité", "sous": "Comment tu fonctionnes", "modeles": ["bigfive", "mbti", "enneagramme"]},
    "valeurs": {"titre": "Valeurs", "sous": "Ce qui compte pour toi", "modeles": ["schwartz"]},
    "energie": {"titre": "Énergie", "sous": "Ce qui te met en mouvement, ce qui te vide", "modeles": ["energie"]},
    "forces": {"titre": "Forces", "sous": "Ce que tu fais naturellement bien", "modeles": ["forces"]},
    "angles-morts": {"titre": "Angles morts", "sous": "Là où tu te freines", "modeles": []},
    "parler": {"titre": "Comment me parler", "sous": "Ton, longueur, quand insister", "modeles": []},
}

# Les modèles et leurs dimensions (valeurs 0-100). « ordre » = l'ordre de dessin (Schwartz : le cercle des valeurs).
MODELES = {
    "bigfive": {"titre": "Big Five", "lentille": "personnalite", "dims": [
        ["O", "Ouverture"], ["C", "Conscienciosité"], ["E", "Extraversion"], ["A", "Agréabilité"], ["N", "Sensibilité émotionnelle"]]},
    "mbti": {"titre": "MBTI", "lentille": "personnalite", "type": True, "dims": [
        ["EI", "Extraversion ↔ Introversion"], ["SN", "Sensation ↔ Intuition"], ["TF", "Pensée ↔ Sentiment"], ["JP", "Jugement ↔ Perception"]],
        "aide": "valeur = % vers la 2e lettre (I, N, F, P) ; 50 = milieu"},
    "enneagramme": {"titre": "Ennéagramme", "lentille": "personnalite", "type": True, "dims": [[str(i), f"Type {i}"] for i in range(1, 10)],
        "aide": "type = ex. « 7w8 » ; valeurs optionnelles : score de chaque type 0-100"},
    "schwartz": {"titre": "Valeurs de Schwartz", "lentille": "valeurs", "dims": [
        ["autonomie", "Autonomie"], ["stimulation", "Stimulation"], ["hedonisme", "Hédonisme"], ["reussite", "Réussite"],
        ["pouvoir", "Pouvoir"], ["securite", "Sécurité"], ["conformite", "Conformité"], ["tradition", "Tradition"],
        ["bienveillance", "Bienveillance"], ["universalisme", "Universalisme"]]},
    "energie": {"titre": "Besoins d'énergie", "lentille": "energie", "dims": [
        ["autonomie", "Autonomie"], ["competence", "Compétence"], ["lien", "Lien aux autres"]],
        "aide": "à quel point chaque besoin est nourri en ce moment (0-100)"},
    "forces": {"titre": "Forces de caractère", "lentille": "forces", "classement": True, "dims": [
        ["creativite", "Créativité"], ["curiosite", "Curiosité"], ["jugement", "Jugement"], ["amour-apprendre", "Amour d'apprendre"],
        ["perspective", "Perspective"], ["bravoure", "Bravoure"], ["perseverance", "Persévérance"], ["honnetete", "Honnêteté"],
        ["enthousiasme", "Enthousiasme"], ["amour", "Amour"], ["gentillesse", "Gentillesse"], ["intelligence-sociale", "Intelligence sociale"],
        ["equipe", "Esprit d'équipe"], ["equite", "Équité"], ["leadership", "Leadership"], ["pardon", "Pardon"], ["humilite", "Humilité"],
        ["prudence", "Prudence"], ["maitrise", "Maîtrise de soi"], ["beaute", "Sens du beau"], ["gratitude", "Gratitude"],
        ["espoir", "Espoir"], ["humour", "Humour"], ["spiritualite", "Spiritualité"]],
        "aide": "valeurs 0-100 (ou rang converti) ; les 5 premières = forces signatures"},
}


def _now() -> str:
    return dt.datetime.now().replace(microsecond=0).isoformat()


def _date(s: str | None) -> str:
    """AAAA, AAAA-MM ou AAAA-MM-JJ (un vieux test dont on ne connaît que l'année reste daté honnêtement)."""
    s = (s or "").strip() or dt.date.today().isoformat()
    for f in ("%Y-%m-%d", "%Y-%m", "%Y"):
        try:
            dt.datetime.strptime(s, f)
            return s
        except ValueError:
            pass
    raise ValueError(f"date invalide : {s!r} (AAAA, AAAA-MM ou AAAA-MM-JJ)")


def _read(name: str, empty: dict) -> dict:
    try:
        return json.loads((DIR / name).read_text())
    except (OSError, ValueError):
        return json.loads(json.dumps(empty))


def _write(name: str, data: dict) -> None:
    DIR.mkdir(parents=True, exist_ok=True)
    tmp = DIR / (name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1))
    tmp.replace(DIR / name)


def _src(s: str) -> str:
    s = (s or "").strip()
    if s not in SOURCES:
        raise ValueError(f"source invalide : {s!r} ({', '.join(SOURCES)})")
    return s


def _event(evs: dict, date: str, titre: str, quoi: str, **extra) -> None:
    evs["evenements"].append({"id": uuid.uuid4().hex[:8], "date": date, "titre": titre[:200], "quoi": quoi, "ajoute": _now(), **extra})


# ---- écriture (CLI iris-profil) ------------------------------------------------------------------

def ajoute_mesure(modele: str, valeurs: dict | None, source: str, date: str | None = None, type_: str = "",
                  ref: str = "", note: str = "", confiance: float | None = None) -> dict:
    if modele not in MODELES:
        raise ValueError(f"modèle inconnu : {modele!r} ({', '.join(MODELES)})")
    M = MODELES[modele]
    keys = {k for k, _ in M["dims"]}
    vals = {}
    for k, v in (valeurs or {}).items():
        if k not in keys:
            raise ValueError(f"dimension inconnue pour {modele} : {k!r} (attendu : {', '.join(sorted(keys))})")
        v = float(v)
        if not 0 <= v <= 100:
            raise ValueError(f"{k} = {v} : les valeurs vont de 0 à 100")
        vals[k] = round(v, 1)
    if not vals and not type_:
        raise ValueError("une mesure a besoin de valeurs ou d'un type")
    if not M.get("type") and not vals:
        raise ValueError(f"{modele} a besoin de valeurs")
    m = {"id": uuid.uuid4().hex[:8], "modele": modele, "date": _date(date), "source": _src(source), "valeurs": vals,
         "type": type_.strip()[:20], "ref": ref.strip()[:400], "note": note.strip()[:600], "ajoute": _now()}
    if confiance is not None:
        m["confiance"] = max(0.0, min(1.0, float(confiance)))
    with _lock:
        d = _read("mesures.json", {"mesures": []})
        d["mesures"].append(m)
        _write("mesures.json", d)
        evs = _read("chronologie.json", {"evenements": []})
        verbe = {"test": "Test passé", "dit": "Résultat donné", "deduit": "Estimation d'Iris"}[m["source"]]
        _event(evs, m["date"], f"{verbe} : {M['titre']}" + (f" ({m['type']})" if m["type"] else ""), "mesure",
               modele=modele, mesure=m["id"], source=m["source"])
        _write("chronologie.json", evs)
    return m


def retire_mesure(mid: str) -> None:
    with _lock:
        d = _read("mesures.json", {"mesures": []})
        n = len(d["mesures"])
        d["mesures"] = [m for m in d["mesures"] if m["id"] != mid]
        if len(d["mesures"]) == n:
            raise ValueError(f"mesure introuvable : {mid}")
        _write("mesures.json", d)
        evs = _read("chronologie.json", {"evenements": []})
        evs["evenements"] = [e for e in evs["evenements"] if e.get("mesure") != mid]
        _write("chronologie.json", evs)


def set_lentille(lid: str, resume: str | None = None) -> dict:
    if lid not in LENTILLES:
        raise ValueError(f"lentille inconnue : {lid!r} ({', '.join(LENTILLES)})")
    with _lock:
        d = _read("lentilles.json", {})
        L = d.setdefault(lid, {"resume": "", "points": []})
        if resume is not None:
            L["resume"] = resume.strip()[:1200]
        L["maj"] = _now()
        _write("lentilles.json", d)
        return L


def ajoute_point(lid: str, texte: str, source: str, ref: str = "", raison: str = "", date: str | None = None) -> dict:
    if lid not in LENTILLES:
        raise ValueError(f"lentille inconnue : {lid!r} ({', '.join(LENTILLES)})")
    if not texte.strip():
        raise ValueError("texte vide")
    p = {"id": uuid.uuid4().hex[:8], "texte": texte.strip()[:600], "source": _src(source), "ref": ref.strip()[:400],
         "raison": raison.strip()[:600], "date": _date(date), "ajoute": _now()}
    with _lock:
        d = _read("lentilles.json", {})
        L = d.setdefault(lid, {"resume": "", "points": []})
        L["points"].append(p)
        L["maj"] = _now()
        _write("lentilles.json", d)
    return p


def retire_point(pid: str) -> None:
    with _lock:
        d = _read("lentilles.json", {})
        for L in d.values():
            n = len(L.get("points", []))
            L["points"] = [p for p in L.get("points", []) if p["id"] != pid]
            if len(L["points"]) != n:
                _write("lentilles.json", d)
                return
    raise ValueError(f"point introuvable : {pid}")


def ajoute_evenement(titre: str, date: str | None = None, recit: str = "", ref: str = "") -> dict:
    with _lock:
        evs = _read("chronologie.json", {"evenements": []})
        _event(evs, _date(date), titre, "moment", recit=recit.strip()[:800], ref=ref.strip()[:400])
        _write("chronologie.json", evs)
        return evs["evenements"][-1]


def set_mode_emploi(texte: str) -> None:
    DIR.mkdir(parents=True, exist_ok=True)
    (DIR / "mode-emploi.md").write_text(texte.strip() + "\n")
    with _lock:
        evs = _read("chronologie.json", {"evenements": []})
        _event(evs, dt.date.today().isoformat(), "Mode d'emploi mis à jour", "mode-emploi")
        _write("chronologie.json", evs)


# ---- lecture (page Contexte) ---------------------------------------------------------------------

def _key(date: str) -> str:
    return (date + "-00-00")[:10] if len(date) < 10 else date


def summary() -> dict:
    mes = _read("mesures.json", {"mesures": []})["mesures"]
    mes.sort(key=lambda m: (_key(m["date"]), m["ajoute"]))
    lent = _read("lentilles.json", {})
    evs = _read("chronologie.json", {"evenements": []})["evenements"]
    evs.sort(key=lambda e: (_key(e["date"]), e["ajoute"]), reverse=True)
    try:
        me = (DIR / "mode-emploi.md").read_text()
        me_maj = dt.datetime.fromtimestamp((DIR / "mode-emploi.md").stat().st_mtime).replace(microsecond=0).isoformat()
    except OSError:
        me, me_maj = "", None
    return {
        "lentilles": [{"id": k, **v, **lent.get(k, {"resume": "", "points": []})} for k, v in LENTILLES.items()],
        "modeles": MODELES,
        "mesures": mes,
        "chronologie": evs,
        "mode_emploi": me,
        "mode_emploi_maj": me_maj,
    }


def texte() -> str:
    """Le profil en texte (pour une session) : dernières mesures, lentilles, mode d'emploi."""
    s = summary()
    out = []
    last: dict = {}
    for m in s["mesures"]:
        last[m["modele"]] = m
    for k, m in last.items():
        M = MODELES[k]
        dims = ", ".join(f"{lab} {m['valeurs'][d]:g}" for d, lab in M["dims"] if d in m["valeurs"])
        n = sum(1 for x in s["mesures"] if x["modele"] == k)
        out.append(f"- {M['titre']} ({m['date']}, {m['source']}{', ' + str(n) + ' mesures' if n > 1 else ''}) : "
                   f"{m['type'] + ' · ' if m['type'] else ''}{dims} [id {m['id']}]")
    for L in s["lentilles"]:
        if L.get("resume") or L.get("points"):
            out.append(f"\n## {L['titre']}\n{L.get('resume', '')}")
            out += [f"- ({p['source']}) {p['texte']} [id {p['id']}]" for p in L.get("points", [])]
    return ("# Mesures\n" + "\n".join(out)) if out else "(profil vide)"
