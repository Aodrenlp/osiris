"""L'alignement de l’utilisateur (page Contexte d'Iris) : dix axes en langage courant, trois voix sur chacun, et leur écart.

Les trois voix (jamais « la vérité », des points de vue datés) :
- pense    : ce qu'il pense être (il se place lui-même, ou ce qu'il a dit : mesures de source « dit ») ;
- tendance : ce qu'il a tendance à être (tests passés, jeux et traces d'usage, moyenne pondérée, le récent compte plus) ;
- iris     : ce qu'Iris lit de lui (placements d'Iris, mesures « deduit »).
Alignement d'un axe = 100 - écart entre les voix présentes. Rien n'est stocké du score : il se recalcule à chaque date
à partir des mesures et des placements, c'est ce qui donne sa courbe dans le temps.

Fichier : <contexte>/profil/alignement.json = {placements, lectures, questions}.
"""
from __future__ import annotations

import collections
import datetime as dt
import glob
import json
import os
import uuid
from zoneinfo import ZoneInfo

import jeux_lib as J
import profil_lib as P

F = "alignement.json"
EMPTY = {"placements": [], "lectures": [], "questions": []}
VOIX = ("pense", "tendance", "iris")
MIN_AXES = 5               # en dessous, pas de score : trop peu pour un chiffre
ALIGNE, ECART = 15, 30     # écart < 15 : aligné ; 15-29 : nuance ; >= 30 : écart

# 0 = pôle gauche, 100 = pôle droit
AXES = {
    "monde": ("Seul", "Entouré", "Où tu recharges et où tu donnes le meilleur"),
    "idees": ("Concret", "Idées", "Ce qui t'attire d'abord"),
    "coeur": ("Tête", "Cœur", "Ce qui pèse le plus quand tu décides"),
    "structure": ("Spontané", "Structuré", "Ta façon d'avancer"),
    "emotion": ("Stable", "À fleur de peau", "Comment tu vis ce qui arrive"),
    "aventure": ("Sécurité", "Aventure", "Face à l'inconnu"),
    "liberte": ("Dans un cadre", "À ma façon", "Ton rapport aux règles et aux attentes"),
    "autres": ("Pour moi", "Pour les autres", "Vers où va ton effort"),
    "action": ("Réfléchir", "Agir", "Ce que tu fais en premier"),
    "finir": ("Commencer", "Finir", "Ce que tu fais le plus naturellement"),
}


def _jour(d: str) -> dt.date:
    """Une date incomplète se place au milieu de sa période (2026-01 -> 15 janvier)."""
    p = [int(x) for x in d.split("-")]
    return dt.date(p[0], p[1] if len(p) > 1 else 7, p[2] if len(p) > 2 else (15 if len(p) > 1 else 1))


def lire() -> dict:
    return {**json.loads(json.dumps(EMPTY)), **P._read(F, EMPTY)}


def _axe(a: str) -> str:
    if a not in AXES:
        raise ValueError(f"axe inconnu : {a!r} ({', '.join(AXES)})")
    return a


# ---- écriture ------------------------------------------------------------------------------------

def place(axe: str, valeur: float, voix: str, raison: str = "", ref: str = "", date: str | None = None,
          confiance: float | None = None) -> dict:
    _axe(axe)
    if voix not in VOIX:
        raise ValueError(f"voix inconnue : {voix!r} ({', '.join(VOIX)})")
    v = float(valeur)
    if not 0 <= v <= 100:
        raise ValueError(f"valeur hors de 0-100 : {valeur}")
    if voix != "pense" and not raison.strip():
        raise ValueError("une tendance ou une lecture d'Iris a besoin de sa raison (--raison)")
    c = {"pense": 1.0, "tendance": 0.6, "iris": 0.5}[voix] if confiance is None else max(0.05, min(1.0, float(confiance)))
    e = {"id": uuid.uuid4().hex[:8], "axe": axe, "voix": voix, "valeur": round(v, 1), "confiance": c, "date": P._date(date),
         "raison": raison.strip()[:600], "ref": ref.strip()[:400], "ajoute": P._now()}
    with P._lock:
        d = lire()
        d["placements"].append(e)
        P._write(F, d)
    return e


def retire(pid: str) -> None:
    with P._lock:
        d = lire()
        n = sum(len(d[k]) for k in EMPTY)
        for k in EMPTY:
            d[k] = [x for x in d[k] if x["id"] != pid]
        if sum(len(d[k]) for k in EMPTY) == n:
            raise ValueError(f"introuvable : {pid}")
        P._write(F, d)


def lecture(axe: str, texte: str, date: str | None = None) -> dict:
    """Ce qui semble le plus vrai sur un axe, après en avoir parlé avec lui (la dernière s'affiche, les autres restent)."""
    _axe(axe)
    if not texte.strip():
        raise ValueError("texte vide")
    e = {"id": uuid.uuid4().hex[:8], "axe": axe, "texte": texte.strip()[:600], "date": P._date(date), "ajoute": P._now()}
    with P._lock:
        d = lire()
        d["lectures"].append(e)
        P._write(F, d)
    return e


def question(texte: str, axe: str = "", pourquoi: str = "") -> dict:
    if axe:
        _axe(axe)
    if not texte.strip():
        raise ValueError("texte vide")
    e = {"id": uuid.uuid4().hex[:8], "texte": texte.strip()[:400], "axe": axe, "pourquoi": pourquoi.strip()[:400],
         "date": dt.date.today().isoformat(), "statut": "ouverte", "reponse": "", "ajoute": P._now()}
    with P._lock:
        d = lire()
        ouvertes = [q for q in d["questions"] if q["statut"] == "ouverte"]
        if len(ouvertes) >= 5:
            raise ValueError("déjà 5 questions ouvertes : en fermer une d'abord (iris-profil question-close ID)")
        d["questions"].append(e)
        P._write(F, d)
    return e


def question_close(qid: str, reponse: str = "") -> None:
    """Close une question ; « auto-AXE » (posée par la page à partir d'un écart) est gardée comme close : elle ne revient
    pas avant un mois."""
    auto = next((q for q in etat()["questions"] if q["id"] == qid and q.get("auto")), None) if qid.startswith("auto-") else None
    with P._lock:
        d = lire()
        if auto:
            q = {k: auto[k] for k in ("texte", "axe", "pourquoi")} | {"id": uuid.uuid4().hex[:8], "date": dt.date.today().isoformat(), "ajoute": P._now()}
            d["questions"].append(q)
        else:
            q = next((q for q in d["questions"] if q["id"] == qid), None)
        if q is None:
            raise ValueError(f"question introuvable : {qid}")
        q.update(statut="close", reponse=reponse.strip()[:600], close_le=dt.date.today().isoformat())
        P._write(F, d)


# ---- des mesures aux axes ------------------------------------------------------------------------

def _depuis_mesure(m: dict) -> list[tuple[str, float, float, bool]]:
    """(axe, valeur, confiance, approximatif) : ce qu'une mesure d'un modèle connu dit de nos axes."""
    v, out = m.get("valeurs") or {}, []
    if m["modele"] == "bigfive":
        out = [(a, v[k], 1.0, False) for k, a in (("E", "monde"), ("O", "idees"), ("C", "structure"), ("N", "emotion")) if k in v]
    elif m["modele"] == "mbti":
        T = (m.get("type") or "").upper()
        for i, (k, a, inverse) in enumerate((("EI", "monde", True), ("SN", "idees", False), ("TF", "coeur", False), ("JP", "structure", True))):
            if k in v:
                out.append((a, 100 - v[k] if inverse else v[k], 0.6, False))
            elif len(T) >= 4 and T[i] in k:          # la lettre seule : un côté, pas un degré
                x = 70 if T[i] == k[1] else 30
                out.append((a, 100 - x if inverse else x, 0.3, True))
    elif m["modele"] == "schwartz":
        def d(plus, moins):
            if all(k in v for k in (*plus, *moins)):
                return 50 + (sum(v[k] for k in plus) / len(plus) - sum(v[k] for k in moins) / len(moins)) / 2
            return None
        for a, x in (("aventure", d(["stimulation"], ["securite"])), ("liberte", d(["autonomie"], ["conformite"])),
                     ("autres", d(["bienveillance", "universalisme"], ["reussite", "pouvoir"]))):
            if x is not None:
                out.append((a, x, 0.8, False))
    c = m.get("confiance")
    return [(a, round(max(0, min(100, x)), 1), round(w * (c if c is not None else 1), 2), ap) for a, x, w, ap in out]


def entrees() -> list[dict]:
    """Tout ce qui place l’utilisateur sur un axe : mesures traduites + placements directs, du plus ancien au plus récent."""
    out = []
    for m in P._read("mesures.json", {"mesures": []})["mesures"]:
        for a, x, w, ap in _depuis_mesure(m):
            out.append({"axe": a, "voix": {"dit": "pense", "test": "tendance", "deduit": "iris"}[m["source"]], "valeur": x,
                        "confiance": w, "approx": ap, "date": m["date"], "ajoute": m["ajoute"], "mesure": m["id"],
                        "titre": P.MODELES[m["modele"]]["titre"] + (f" ({m['type']})" if m.get("type") else ""),
                        "raison": m.get("note", "")})
    for p in lire()["placements"]:
        out.append({**p, "approx": False, "titre": {"pense": "Tu t'es placé", "tendance": "Tes traces", "iris": "Lecture d'Iris"}[p["voix"]]})
    out += [{"id": f"{x['mesure']}-{x['axe']}", **x} for x in J.indices()]
    out.sort(key=lambda e: (_jour(e["date"]), e["ajoute"]))
    return out


def _voix(es: list[dict], au: dt.date) -> dict | None:
    """Une voix à une date : la dernière parole pour « pense » et « iris », une moyenne pondérée pour « tendance »."""
    es = [e for e in es if _jour(e["date"]) <= au]
    if not es:
        return None
    if es[0]["voix"] != "tendance":
        e = es[-1]
        return {"valeur": e["valeur"], "confiance": e["confiance"], "approx": e["approx"], "date": e["date"], "n": len(es), "sources": [e]}
    ws = [e["confiance"] * 0.5 ** ((au - _jour(e["date"])).days / 365) for e in es]
    v, ap = sum(e["valeur"] * w for e, w in zip(es, ws)) / sum(ws), all(e["approx"] for e in es)
    if ap and len(es) >= 6:                          # assez d'indices d'un côté ou de l'autre finissent par dire un degré
        v, ap = max(0, min(100, 50 + (v - 50) * 1.6)), False
    return {"valeur": round(v, 1), "confiance": round(min(1, sum(ws)), 2), "approx": ap, "date": es[-1]["date"], "n": len(es), "sources": es[::-1][:4]}


def _entre(a: dict, b: dict) -> float:
    """L'écart entre deux voix. Une voix approximative (lettre de MBTI) dit un côté, pas un degré : du même côté, pas
    d'écart ; il grandit seulement en passant de l'autre côté."""
    x, y = a["valeur"], b["valeur"]
    if a["approx"] == b["approx"]:
        return abs(x - y)
    if a["approx"]:
        x, y = y, x                                  # x précis, y = 70 ou 30
    d = 55 - x if y > 50 else x - 45                 # de combien il sort du côté annoncé
    return 0 if d <= 0 else max(d * 1.6, abs(x - y)) if d >= 25 else d * 1.6


def _diag(v: dict) -> dict | None:
    """Ce que l'écart raconte. « angle mort » = ses tendances et Iris s'accordent, mais pas avec ce qu'il pense."""
    vals = {k: x for k, x in v.items() if x}
    if len(vals) < 2:
        return None
    ks = list(vals)
    ec = min(100, max(_entre(vals[a], vals[b]) for i, a in enumerate(ks) for b in ks[i + 1:]))
    kind, mot = ("aligne", "Aligné") if ec < ALIGNE else ("nuance", "Nuance") if ec < ECART else ("ecart", "Écart à explorer")
    if len(vals) == 3 and ec >= ECART:
        p, t, i = vals["pense"], vals["tendance"], vals["iris"]
        if _entre(t, i) < ALIGNE:
            kind, mot = "angle-mort", "Angle mort possible"
        elif _entre(p, t) < ALIGNE:
            kind, mot = "iris-seule", "Iris se trompe peut-être"
        elif _entre(p, i) < ALIGNE:
            kind, mot = "tendance-seule", "Tes tendances disent autre chose"
    return {"ecart": round(ec), "alignement": round(100 - ec), "etat": kind, "mot": mot,
            "poids": round(sum(x["confiance"] for x in v.values() if x) / len(vals), 3)}


def _global(par_axe: dict, au: dt.date) -> dict:
    ds = [d for d in (_diag({k: _voix(vs.get(k, []), au) for k in VOIX}) for vs in par_axe.values()) if d]
    w = sum(d["poids"] for d in ds)
    return {"score": round(sum(d["alignement"] * d["poids"] for d in ds) / w) if w and len(ds) >= MIN_AXES else None,
            "comparables": len(ds)}


def _paires(axes: list[dict]) -> list[dict]:
    """L'accord deux à deux : ce qu'il dit et ses tests, ce qu'il dit et Iris, ses tests et Iris."""
    out = []
    for a, b in (("pense", "tendance"), ("pense", "iris"), ("tendance", "iris")):
        xs = [100 - min(100, _entre(x["voix"][a], x["voix"][b])) for x in axes if x["voix"][a] and x["voix"][b]]
        out.append({"a": a, "b": b, "n": len(xs), "accord": round(sum(xs) / len(xs)) if len(xs) >= 3 else None})
    return out


def _pole(axe: str, v: float) -> str:
    g, d, _ = AXES[axe]
    return "entre les deux" if 40 < v < 60 else ("plutôt « " if 25 < v < 75 else "nettement « ") + (d if v >= 60 else g) + " »"


def _question_auto(axe: str, v: dict, d: dict) -> dict:
    g, dr, _ = AXES[axe]
    p, t, i = ((v[k] or {}).get("valeur") for k in VOIX)
    tests = "tes tests disent" if all(e.get("mesure") for e in (v["tendance"] or {"sources": []})["sources"]) else "tes tests et tes traces disent"
    if d["etat"] == "angle-mort":
        q = f"Tu te vois {_pole(axe, p)}, mais tes tendances et ma lecture disent {_pole(axe, (t + i) / 2)}. Raconte-moi une situation récente où tu avais raison, et une où c'était l'inverse ?"
    elif d["etat"] == "iris-seule":
        q = f"Je te lis {_pole(axe, i)}, toi et tes tests disent {_pole(axe, p)}. Qu'est-ce que j'ai mal compris ?"
    elif p is not None and t is not None:
        q = f"Tu te vois {_pole(axe, p)}, {tests} {_pole(axe, t)}. Est-ce que tu as changé, ou est-ce que ça dépend du contexte ?"
    elif p is not None:
        q = f"Tu te vois {_pole(axe, p)}, je te lis {_pole(axe, i)}. Qu'est-ce que je ne vois pas ?"
    else:
        q = f"{tests.capitalize()} {_pole(axe, t)}, je te lis {_pole(axe, i)}. Où te places-tu, toi ?"
    return {"id": "auto-" + axe, "texte": q, "axe": axe, "pourquoi": f"{d['ecart']} points d'écart sur {g} ↔ {dr}", "auto": True, "statut": "ouverte"}


def etat(auj: dt.date | None = None) -> dict:
    auj = auj or dt.date.today()
    d, es = lire(), entrees()
    par_axe: dict = {a: {} for a in AXES}
    for e in es:
        par_axe[e["axe"]].setdefault(e["voix"], []).append(e)
    lect = {x["axe"]: x for x in sorted(d["lectures"], key=lambda x: (_jour(x["date"]), x["ajoute"]))}
    axes = []
    for a, (g, dr, sous) in AXES.items():
        v = {k: _voix(par_axe[a].get(k, []), auj) for k in VOIX}
        axes.append({"id": a, "gauche": g, "droite": dr, "sous": sous, "voix": v, "diag": _diag(v), "lecture": lect.get(a)})
    # la courbe : un point à chaque date où quelque chose a bougé
    courbe = []
    for j in sorted({_jour(e["date"]) for e in es if _jour(e["date"]) <= auj} | ({auj} if es else set())):
        c = _global(par_axe, j)
        if c["score"] is not None:
            courbe.append({"date": j.isoformat(), **c})
    now = _global(par_axe, auj)
    recul = (auj - min(_jour(e["date"]) for e in es)).days if es else 0
    # solide = beaucoup d'axes, du recul, ET de vraies mesures derrière (dix réponses à un jeu ne suffisent pas)
    fermes = sum(1 for x in axes if sum(1 for v in x["voix"].values() if v and v["confiance"] >= 0.5 and not v["approx"]) >= 2)
    solidite = ("" if now["score"] is None else "Premier aperçu" if now["comparables"] < 7 or fermes < 3 else "Se précise" if now["comparables"] < 9 or recul < 180 or fermes < 7 else "Solide")
    ouvertes = [q for q in d["questions"] if q["statut"] == "ouverte"]
    deja = {q["axe"] for q in d["questions"] if q["statut"] == "ouverte" or
            (q.get("close_le") and (auj - dt.date.fromisoformat(q["close_le"])).days < 30)}
    trou = sorted((x for x in axes if x["diag"] and x["diag"]["ecart"] >= 25 and x["id"] not in deja
                   and not (x["lecture"] and (auj - _jour(x["lecture"]["date"])).days < 30)), key=lambda x: -x["diag"]["ecart"])
    autos = [_question_auto(x["id"], x["voix"], x["diag"]) for x in trou][:max(0, 3 - len(ouvertes))]
    return {**now, "total": len(AXES), "min": MIN_AXES, "solidite": solidite, "recul": recul, "apports": len({e.get("mesure") or e["id"] for e in es}),
            "axes": axes, "paires": _paires(axes), "courbe": courbe, "questions": (ouvertes + autos)[:5]}


def evenements() -> list[dict]:
    """Ce qui s'ajoute à la chronologie : ses placements (groupés par jour), les lectures partagées, les questions closes."""
    d, out = lire(), []
    groupes = collections.defaultdict(list)
    for p in d["placements"]:
        groupes[(p["date"], p["voix"])].append(p)
    for (date, voix), ps in groupes.items():
        axes = list(dict.fromkeys(p["axe"] for p in ps))
        out.append({"id": "pl-" + ps[0]["id"], "date": date, "ajoute": ps[-1]["ajoute"], "quoi": "placement", "voix": voix,
                    "titre": {"pense": "Tu t'es placé", "tendance": "Tes traces lues par Iris", "iris": "Iris t'a situé"}[voix]
                    + f" sur {len(axes)} axe{'s' if len(axes) > 1 else ''}",
                    "recit": ", ".join(f"{AXES[a][0]} ↔ {AXES[a][1]}" for a in axes)})
    for x in d["lectures"]:
        out.append({"id": "le-" + x["id"], "date": x["date"], "ajoute": x["ajoute"], "quoi": "lecture", "recit": x["texte"],
                    "titre": f"Ce qui semble vrai : {AXES[x['axe']][0]} ↔ {AXES[x['axe']][1]}"})
    for q in d["questions"]:
        if q["statut"] == "close" and q.get("reponse"):
            out.append({"id": "qu-" + q["id"], "date": q["close_le"], "ajoute": q["ajoute"], "quoi": "lecture", "titre": q["texte"], "recit": q["reponse"]})
    return out


# ---- les traces d'usage --------------------------------------------------------------------------
# Des faits comptés dans Iris et Harness (dates, projets, nombre d'échanges), jamais le contenu des conversations.
SESSIONS = os.environ.get("CONTEXTE_SESSIONS", "/var/lib/iris/sessions:/var/lib/claude-maxxing/sessions")
TACHES = os.environ.get("CONTEXTE_TACHES", "/root/iris-workspace/tasks.json:/root/maxxing/tasks.json")
TZ = ZoneInfo("Europe/Paris")


def traces(jours: int = 90, auj: dt.date | None = None) -> dict:
    auj = auj or dt.datetime.now(TZ).date()
    debut = auj - dt.timedelta(days=jours - 1)
    par_jour, projets, heures, conv, courtes, echanges = collections.defaultdict(int), collections.Counter(), collections.Counter(), 0, 0, 0
    for base in SESSIONS.split(":"):
        for f in glob.glob(base + "/*.json"):
            try:
                with open(f) as fh:
                    s = json.load(fh)
                if s.get("cron") or s.get("source") in ("cron", "system") or not s.get("turns"):
                    continue
                cree = dt.datetime.fromtimestamp(s["created"], TZ)
                actifs = [x for x in s.get("days") or {} if debut.isoformat() <= x <= auj.isoformat()]
            except (OSError, ValueError, KeyError, TypeError, AttributeError):
                continue
            if not actifs:
                continue
            conv += 1
            echanges += s["turns"]
            courtes += s["turns"] == 1
            heures[cree.hour] += 1
            bouts = (s.get("path") or "").split("/")
            for x in actifs:
                par_jour[x] += 1
                if len(bouts) > 1 and bouts[1] not in ("general", "system", "jarvis"):
                    projets[bouts[1]] += 1
    for p in list(projets):                            # un projet renommé en plus long (« x » -> « x-et-y ») reste le même
        court = next((q for q in projets if q != p and p.startswith(q + "-")), None)
        if court:
            projets[court] += projets.pop(p)
    creees = finies = 0
    t0 = dt.datetime.combine(debut, dt.time(), TZ).timestamp()
    for f in TACHES.split(":"):
        try:
            with open(f) as fh:
                ts = json.load(fh).get("tasks", [])
        except (OSError, ValueError):
            continue
        for t in ts:
            if "propose" in (t.get("labels") or []):       # proposée par l'IA, pas encore la sienne
                continue
            creees += (t.get("created") or 0) >= t0
            finies += t.get("status") == "done" and (t.get("done_at") or 0) >= t0
    if not par_jour:
        return {"jours": []}
    premier = max(debut, dt.date.fromisoformat(min(par_jour)))
    suite = [premier + dt.timedelta(days=i) for i in range((auj - premier).days + 1)]
    return {"jours": [{"date": x.isoformat(), "n": par_jour.get(x.isoformat(), 0)} for x in suite], "recul": len(suite),
            "actifs": len(par_jour), "conversations": conv, "echanges": echanges, "courtes": courtes,
            "projets": projets.most_common(8), "nb_projets": len(projets), "taches_creees": creees, "taches_finies": finies,
            "soir": sum(n for h, n in heures.items() if h >= 21 or h < 5)}


def texte() -> str:
    e = etat()
    out = [f"Alignement global : {e['score'] if e['score'] is not None else '–'} ({e['comparables']}/{e['total']} axes comparables, {e['solidite'] or 'trop peu pour un score, il en faut ' + str(MIN_AXES)})"]
    for x in e["axes"]:
        v = " · ".join(f"{k} {y['valeur']:g}{'~' if y['approx'] else ''} ({y['date']})" for k, y in x["voix"].items() if y)
        out.append(f"- {x['id']} [0 {x['gauche']} ↔ {x['droite']} 100] : {v or 'rien'}" + (f" → {x['diag']['mot']}, écart {x['diag']['ecart']}" if x["diag"] else "")
                   + (f"\n    lecture ({x['lecture']['date']}) : {x['lecture']['texte']}" if x["lecture"] else ""))
    qs = [q for q in e["questions"] if not q.get("auto")]
    if qs:
        out.append("Questions ouvertes :\n" + "\n".join(f"- [{q['id']}] {q['texte']}" for q in qs))
    out.append("(~ = lettre de MBTI seule : un côté, pas un degré)")
    return "\n".join(out)


def texte_traces() -> str:
    t = traces()
    if not t["jours"]:
        return "aucune trace"
    return (f"Traces ({t['recul']} jours de recul, Iris + Harness, faits comptés, pas interprétés) :\n"
            f"- {t['actifs']} jours actifs sur {t['recul']} ; {t['conversations']} conversations, {t['echanges']} échanges ; "
            f"{t['courtes']} conversations d'un seul échange ; {t['soir']} commencées entre 21 h et 5 h\n"
            f"- {t['nb_projets']} projets touchés ; jours de présence par projet : " + ", ".join(f"{p} {n}" for p, n in t["projets"]) + "\n"
            f"- tâches créées {t['taches_creees']}, finies {t['taches_finies']} (hors propositions de l'IA)")
