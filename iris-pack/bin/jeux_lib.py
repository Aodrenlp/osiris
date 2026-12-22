"""Alimenter le contexte de l’utilisateur sans y passer du temps : des jeux et des tests à faire dans la page, sans IA.

- duels     « Tu préfères ? » : une situation, deux façons de faire. Chaque situation éclaire un axe de l'alignement ;
            une réponse = un petit indice (un côté, pas un degré), c'est leur accumulation qui compte.
- vraifaux  des phrases d'Iris sur lui : c'est moi / ça dépend / pas moi (réactions).
- bigfive, schwartz, energie : les questionnaires, un item à la fois ; le résultat devient une mesure (source « test »).
- recharge  ce qui l'a rechargé, ce qui l'a vidé (points de la lentille énergie, source « dit »).

Fichier : <contexte>/profil/jeux.json = {"parties": [...], "reactions": [...]} ; les réponses brutes y restent.
"""
from __future__ import annotations

import datetime as dt
import uuid

import profil_lib as P

F = "jeux.json"
EMPTY = {"parties": [], "reactions": []}
PAR_PARTIE = 10

# axe : [(situation, façon du pôle gauche, façon du pôle droit)] ; jamais d'étiquette, toujours une situation
DUELS = {
    "monde": [("Vendredi soir, grosse semaine derrière toi.", "Un plat, un film, personne", "Une tablée de copains"),
              ("Une idée te tombe dessus.", "Je la creuse d'abord seul", "J'appelle quelqu'un pour en parler"),
              ("Trois jours libres, demain.", "Je pars seul", "Je monte un truc à plusieurs"),
              ("Là où tu avances le mieux.", "Porte fermée, casque sur les oreilles", "Un lieu plein de monde")],
    "idees": [("On te montre une machine étrange.", "Comment on s'en sert ?", "Quel principe il y a derrière ?"),
              ("Un livre pour le train.", "Un guide, avec des étapes", "Un essai qui retourne le cerveau"),
              ("Au dîner, la conversation part sur…", "Ce qui s'est passé aujourd'hui", "Ce que le monde pourrait devenir"),
              ("Un projet commence vraiment quand…", "Le premier exemplaire existe", "La vision est claire")],
    "coeur": [("Deux belles propositions, une seule place.", "Un tableau pour et contre", "Celle qui me fait vibrer"),
              ("Un ami te raconte un problème.", "Je cherche la solution", "Je cherche ce qu'il ressent"),
              ("Quelqu'un a tort, et il est touché.", "Je dis quand même ce qui est juste", "Je m'occupe d'abord de lui"),
              ("Un achat important.", "Je compare les fiches", "Je le sens ou je ne le sens pas")],
    "structure": [("Voyage demain matin.", "Un billet aller, on verra", "Itinéraire et réservations"),
                  ("Ton dimanche idéal.", "Au fil de l'eau", "Trois choses prévues, trois choses faites"),
                  ("Un imprévu casse ton plan.", "Tant mieux, j'improvise", "Je refais un plan"),
                  ("Ton bureau, un jour normal.", "Des piles qui vivent", "Tout a sa place")],
    "emotion": [("Une critique sèche, le matin.", "Oubliée à midi", "Elle me suit toute la journée"),
                ("Un violon dans la rue, magnifique.", "J'apprécie en marchant", "Je m'arrête, j'ai des frissons"),
                ("L'avant-veille d'un grand jour.", "Je dors très bien", "Ça tourne dans ma tête"),
                ("Une dispute, vite réglée.", "Une heure après, c'est passé", "J'y repense longtemps")],
    "aventure": [("Au restaurant.", "Le plat que j'adore", "Celui que je ne sais pas prononcer"),
                 ("1 000 € tombent du ciel.", "De côté", "Dans une expérience"),
                 ("Un métier inconnu, à partir de lundi.", "Je garde ce que j'ai", "J'essaie"),
                 ("La nuit, une petite route sans panneau.", "Je reste sur la route connue", "Je tourne")],
    "liberte": [("On te donne une recette.", "Je la suis", "Je change au moins deux choses"),
                ("Une règle te paraît absurde.", "Je la suis, et je le dis", "Je fais autrement"),
                ("Apprendre quelque chose de nouveau.", "Un cours, avec un programme", "Je bricole dans mon coin"),
                ("Tout le monde attend une réponse polie.", "Je joue le jeu", "Je réponds à ma façon")],
    "autres": [("Une heure de libre, inattendue.", "Je la prends pour moi", "Je rends le service promis"),
               ("Tu gagnes un prix.", "Je pense à ce que ça m'ouvre", "Je pense à qui ça peut servir"),
               ("Choix du film, à quatre.", "Je dis ce que je veux voir", "Je prends ce qui plaira à tous"),
               ("Un projet réussi. Le meilleur, c'est…", "D'en être fier", "Que ça ait servi à quelqu'un")],
    "action": [("Un meuble en kit.", "Je lis la notice", "Je commence à visser"),
               ("Une bonne idée, à 22 h.", "Je la note, j'y pense demain", "Je commence maintenant"),
               ("Plus d'internet.", "Je cherche ce qui cloche", "Je redémarre tout et je vois"),
               ("Un nouveau jeu de société.", "Les règles d'abord", "On joue, on verra")],
    "finir": [("Samedi matin, café.", "J'ouvre un nouveau projet", "Je boucle celui d'avant"),
              ("Le plus beau moment d'un projet.", "Le premier jour", "Le dernier"),
              ("Un livre moyen, page 120.", "J'en prends un autre", "Je vais au bout"),
              ("C'est fait à 90 %.", "L'essentiel est là, je passe à la suite", "Les 10 % qui restent me démangent")],
}
ITEMS = {f"{a}{i}": (a, *x) for a, xs in DUELS.items() for i, x in enumerate(xs)}

# Mini-IPIP (Donnellan et al. 2006, domaine public) : (phrase, trait, inversée)
BIGFIVE = [("Je suis l'âme de la fête", "E", 0), ("Je ressens de la sympathie pour ce que ressentent les autres", "A", 0),
           ("Je fais les tâches tout de suite", "C", 0), ("J'ai de fréquentes sautes d'humeur", "N", 0), ("J'ai une imagination débordante", "O", 0),
           ("Je ne parle pas beaucoup", "E", 1), ("Je ne m'intéresse pas vraiment aux autres", "A", 1),
           ("J'oublie souvent de ranger les choses à leur place", "C", 1), ("Je suis détendu la plupart du temps", "N", 1),
           ("Les idées abstraites ne m'intéressent pas", "O", 1), ("Je parle à beaucoup de gens différents en soirée", "E", 0),
           ("Je ressens les émotions des autres", "A", 0), ("J'aime l'ordre", "C", 0), ("Je m'énerve facilement", "N", 0),
           ("J'ai du mal à comprendre les idées abstraites", "O", 1), ("Je reste en retrait", "E", 1),
           ("Les problèmes des autres ne m'intéressent pas", "A", 1), ("Je mets le désordre partout", "C", 1),
           ("Je me sens rarement abattu", "N", 1), ("Je n'ai pas beaucoup d'imagination", "O", 1)]
# PVQ-21 (Schwartz), à la première personne : (« Il est important pour moi de… », valeur)
SCHWARTZ = [("avoir des idées nouvelles, être créatif, faire les choses à ma façon", "autonomie"), ("être riche, avoir de l'argent et de belles choses", "pouvoir"),
            ("voir chacun traité de façon égale", "universalisme"), ("montrer mes capacités, être admiré pour ce que je fais", "reussite"),
            ("vivre dans un environnement sûr", "securite"), ("faire beaucoup de choses différentes, chercher la nouveauté", "stimulation"),
            ("faire ce qu'on me demande, suivre les règles", "conformite"), ("écouter les gens différents de moi, essayer de les comprendre", "universalisme"),
            ("rester humble et modeste", "tradition"), ("prendre du bon temps", "hedonisme"), ("décider moi-même, être libre", "autonomie"),
            ("aider les gens autour de moi, prendre soin d'eux", "bienveillance"), ("réussir, voir mes réussites reconnues", "reussite"),
            ("savoir que l'État protège de tous les dangers", "securite"), ("vivre l'aventure, prendre des risques", "stimulation"),
            ("toujours bien me comporter", "conformite"), ("être respecté, que les autres fassent ce que je dis", "pouvoir"),
            ("être loyal envers mes amis, me dévouer à mes proches", "bienveillance"), ("protéger la nature", "universalisme"),
            ("suivre la tradition, les coutumes de ma famille", "tradition"), ("chercher les occasions de me faire plaisir", "hedonisme")]
ENERGIE = [("Je choisis ce que je fais", "autonomie", 0), ("Je me sens capable", "competence", 0), ("Je me sens proche des gens qui comptent", "lien", 0),
           ("Je me sens contraint", "autonomie", 1), ("Je doute de réussir ce que j'entreprends", "competence", 1), ("Je me sens seul", "lien", 1),
           ("Mes journées reflètent ce qui compte pour moi", "autonomie", 0), ("Je progresse", "competence", 0), ("Je me sens compris", "lien", 0)]

TESTS = {
    "bigfive": {"titre": "Big Five", "intro": "Est-ce que ça te ressemble, en général ?", "items": BIGFIVE, "max": 5, "bouts": ["Pas du tout moi", "Tout à fait moi"]},
    "schwartz": {"titre": "Tes valeurs", "intro": "Il est important pour moi de…", "items": SCHWARTZ, "max": 6, "bouts": ["Pas du tout moi", "Tout à fait moi"]},
    "energie": {"titre": "Ton énergie", "intro": "Ces dernières semaines…", "items": ENERGIE, "max": 5, "bouts": ["Pas du tout", "Tout à fait"]},
}


def lire() -> dict:
    d = P._read(F, EMPTY)
    return {k: d.get(k, []) for k in EMPTY}


def parties(jeu: str) -> list[dict]:
    return [p for p in lire()["parties"] if p["jeu"] == jeu]


def _vus() -> dict:
    n: dict = {}
    for p in parties("duels"):
        for k in p["reponses"]:
            n[k] = n.get(k, 0) + 1
    return n


def jeu(jid: str, phrases: list[dict] | None = None) -> dict:
    """Ce qu'il faut pour jouer : les items, dans l'ordre."""
    if jid == "duels":
        vus, out = _vus(), []
        for a in DUELS:                                 # une situation par axe, la moins vue d'abord
            k = min((f"{a}{i}" for i in range(len(DUELS[a]))), key=lambda k: (vus.get(k, 0), k))
            _, s, g, d = ITEMS[k]
            out.append({"id": k, "texte": s, "gauche": g, "droite": d})
        import random
        random.shuffle(out)
        for x in out:                                   # le côté affiché ne trahit pas l'axe
            x["inverse"] = random.random() < 0.5
        return {"id": jid, "genre": "duel", "titre": "Tu préfères ?", "intro": "Le premier réflexe, pas le bon.", "items": out[:PAR_PARTIE]}
    if jid == "vraifaux":
        return {"id": jid, "genre": "avis", "titre": "Vrai ou faux ?", "intro": "Voici ce qu'Iris croit savoir de toi.", "items": (phrases or [])[:8]}
    if jid in TESTS:
        T = TESTS[jid]
        return {"id": jid, "genre": "echelle", "titre": T["titre"], "intro": T["intro"], "max": T["max"], "bouts": T["bouts"],
                "items": [{"id": str(i), "texte": x[0]} for i, x in enumerate(T["items"])]}
    raise ValueError(f"jeu inconnu : {jid!r}")


def _scores(jid: str, rep: dict) -> dict:
    T, par = TESTS[jid], {}
    for i, x in enumerate(T["items"]):
        try:
            v = int(rep[str(i)])
        except (KeyError, TypeError, ValueError):
            raise ValueError(f"il manque la réponse {i + 1}") from None
        if not 1 <= v <= T["max"]:
            raise ValueError(f"réponse {i + 1} hors de l'échelle")
        par.setdefault(x[1], []).append(T["max"] + 1 - v if len(x) > 2 and x[2] else v)
    moy = {k: sum(v) / len(v) for k, v in par.items()}
    if jid == "schwartz":                              # priorité relative : ce qui passe avant le reste, chez lui
        tout = sum(sum(v) for v in par.values()) / len(T["items"])
        return {k: max(0, min(100, 50 + (m - tout) * 20)) for k, m in moy.items()}
    return {k: (m - 1) / 4 * 100 for k, m in moy.items()}


def jouer(jid: str, rep: dict) -> dict:
    """Enregistre une partie ; un test devient une mesure datée. -> {mesure?}"""
    rep = {str(k): v for k, v in (rep or {}).items()}
    p = {"id": uuid.uuid4().hex[:8], "jeu": jid, "date": dt.date.today().isoformat(), "ajoute": P._now()}
    m = None
    if jid == "duels":
        rep = {k: v for k, v in rep.items() if k in ITEMS and v in (0, 50, 100)}
        if not rep:
            raise ValueError("aucune réponse")
    elif jid in TESTS:
        sc = _scores(jid, rep)
        if jid == "schwartz" and len(set(rep.values())) == 1 or jid == "bigfive" and len(set(rep.values())) == 1:
            raise ValueError("toutes les réponses sont identiques : le résultat ne voudrait rien dire")
        m = P.ajoute_mesure(jid, sc, "test", ref="test passé dans Iris",
                            note={"energie": "Questionnaire maison, 9 phrases.", "bigfive": "Mini-IPIP, 20 phrases.", "schwartz": "PVQ-21, 21 phrases ; priorité relative."}[jid])
        p["mesure"] = m["id"]
    else:
        raise ValueError(f"jeu inconnu : {jid!r}")
    p["reponses"] = rep
    with P._lock:
        d = lire()
        d["parties"].append(p)
        P._write(F, d)
    return {"mesure": m}


def reagir(l: list[dict]) -> int:
    """Ses réactions aux phrases d'Iris : [{cle, texte, avis: oui|depend|non}] (la dernière compte)."""
    now = P._now()
    ok = [{"id": uuid.uuid4().hex[:8], "cle": str(x["cle"])[:80], "texte": str(x.get("texte") or "")[:600], "avis": x["avis"],
                          "date": now[:10], "ajoute": now} for x in l if x.get("cle") and x.get("avis") in ("oui", "depend", "non")]
    if not ok:
        raise ValueError("aucune réaction")
    with P._lock:
        d = lire()
        d["reactions"] += ok
        P._write(F, d)
    return len(ok)


def reactions() -> dict:
    """clé -> dernière réaction."""
    return {r["cle"]: r for r in lire()["reactions"]}


def recharge(plus: str, moins: str) -> int:
    n = 0
    for pre, t in (("Ce qui t'a rechargé : ", plus), ("Ce qui t'a vidé : ", moins)):
        if t.strip():
            P.ajoute_point("energie", pre + t.strip()[:400], "dit", ref="page Contexte")
            n += 1
    if not n:
        raise ValueError("écris au moins une des deux")
    return n


def indices() -> list[dict]:
    """Les duels, en indices pour les axes : un côté (70 ou 30), pas un degré, et peu de poids chacun."""
    out = []
    for p in parties("duels"):
        for k, v in p["reponses"].items():
            if k in ITEMS:
                a, s, g, d = ITEMS[k]
                out.append({"axe": a, "voix": "tendance", "valeur": {0: 30, 50: 50, 100: 70}[v], "confiance": 0.15, "approx": True, "date": p["date"],
                            "ajoute": p["ajoute"], "mesure": p["id"], "titre": "Jeu « Tu préfères ? »", "raison": f"{s} → {g if v == 0 else d if v == 100 else 'ça dépend'}"})
    return out


def evenements() -> list[dict]:
    d, out, jours = lire(), [], {}
    for p in d["parties"]:
        if p["jeu"] == "duels":
            out.append({"id": "je-" + p["id"], "date": p["date"], "ajoute": p["ajoute"], "quoi": "jeu", "titre": "Jeu « Tu préfères ? »",
                        "recit": f"{len(p['reponses'])} situations"})
    for r in d["reactions"]:
        jours.setdefault(r["date"], []).append(r)
    for j, rs in jours.items():
        n = {a: sum(r["avis"] == a for r in rs) for a in ("oui", "depend", "non")}
        out.append({"id": "re-" + rs[0]["id"], "date": j, "ajoute": rs[-1]["ajoute"], "quoi": "reaction",
                    "titre": f"Tu as réagi à {len(rs)} phrase{'s' if len(rs) > 1 else ''} d'Iris",
                    "recit": ", ".join(f"{n[a]} « {t} »" for a, t in (("oui", "c'est moi"), ("depend", "ça dépend"), ("non", "pas moi")) if n[a])})
    return out


# ---- quoi proposer maintenant ----------------------------------------------------------------------

RECITS = ["La dernière fois que tu as perdu la notion du temps, tu faisais quoi ?", "Une décision récente dont tu es content : comment tu l'as prise ?",
          "Un moment de cette semaine que tu aurais voulu prolonger.", "La dernière fois que tu as dit oui alors que tu pensais non.",
          "Quelque chose que tu as abandonné, et ce que ça t'a appris.", "Quelqu'un qui t'a dit une chose vraie sur toi.",
          "Un truc que tu fais mieux que la plupart des gens, sans effort.", "La dernière chose qui t'a mis en colère, vraiment."]


def recit(auj: dt.date | None = None) -> str:
    return RECITS[(auj or dt.date.today()).toordinal() % len(RECITS)]


def alimenter(axes: list[dict], mesures: list[dict], phrases: int, energie_auj: bool) -> list[dict]:
    """Les activités, la plus utile d'abord. genre : jeu, test, parole, discussion, fichier."""
    auj = dt.date.today()

    def age(modele):
        ds = [m["date"] for m in mesures if m["modele"] == modele]
        return (auj - dt.date.fromisoformat((max(ds) + "-01-01")[:10] if len(max(ds)) == 4 else (max(ds) + "-15")[:10])).days if ds else None
    out = []

    def add(poids, jid, titre, duree, genre, pourquoi):
        out.append({"id": jid, "titre": titre, "duree": duree, "genre": genre, "pourquoi": pourquoi, "poids": poids})
    if phrases:
        add(95, "vraifaux", "Vrai ou faux ?", "1 min", "jeu", f"{phrases} phrase{'s' if phrases > 1 else ''} d'Iris sur toi à juger")
    places = [x["voix"]["pense"] for x in axes if x["voix"]["pense"] and not x["voix"]["pense"]["approx"]]
    vieux = bool(places) and (auj - dt.date.fromisoformat(max(v["date"] for v in places))).days > 30 if places and all(len(v["date"]) == 10 for v in places) else False
    add(92 if not places else 40 if vieux else 8, "placer", "Me placer", "1 min", "parole", "Où tu te vois, sur dix axes" if not places else "Vois si tu te places toujours pareil")
    vus = _vus()
    reste = sum(1 for k in ITEMS if k not in vus)
    add(90 if not vus else 58 if reste else 20, "duels", "Tu préfères ?", "1 min", "jeu", "Dix situations, dix réflexes" if not vus else f"Encore {reste} situations jamais vues" if reste else "Rejoue : tes réflexes ont peut-être changé")
    a = age("bigfive")
    add(80 if a is None else 35 if a > 180 else 5, "bigfive", "Big Five", "3 min", "test", "Le test le plus solide, et il te manque" if a is None else "Ta dernière mesure date : a-t-elle bougé ?" if a > 180 else "Fait récemment")
    a = age("energie")
    add(72 if a is None else 60 if a > 14 else 4, "energie", "Ton énergie", "2 min", "test", "Autonomie, compétence, lien : lequel manque ?" if a is None or a > 14 else "Fait il y a peu")
    if not energie_auj:
        add(66, "recharge", "Recharge ou vide", "30 s", "parole", "Ce qui t'a donné de l'élan, ce qui t'en a pris")
    if not any(x["voix"]["iris"] for x in axes):
        add(64, "situer", "Laisser Iris te situer", "2 min", "discussion", "Il manque son regard pour comparer")
    add(56, "recit", "Raconter un moment", "5 min", "discussion", recit(auj))
    add(45, "fichier", "Donner un fichier", "30 s", "fichier", "Une note, un bilan, une capture de test")
    a = age("schwartz")
    add(74 if a is None else 34 if a > 90 else 3, "schwartz", "Tes valeurs", "3 min", "test", "Ce qui passe avant le reste, chez toi" if a is None else "Une partie de ton dernier résultat était estimée" if any(m["modele"] == "schwartz" and (m.get("confiance") or 1) < 1 for m in mesures) else "À refaire pour voir ce qui bouge")
    add(25, "resultat", "J'ai déjà un résultat", "2 min", "discussion", "Un test passé ailleurs, à retrouver ou à coller")
    return sorted(out, key=lambda x: -x["poids"])
