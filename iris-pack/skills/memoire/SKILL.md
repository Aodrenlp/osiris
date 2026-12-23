---
name: memoire
description: Retrouver, reprendre ou fusionner des conversations passées, importer celles de ChatGPT ou Claude, et savoir ce qui est déjà su. À utiliser quand on dit « on en avait parlé », « reprends la discussion sur… », « fusionne ces conversations », « qu'est-ce que tu sais de… », « importe mes conversations », ou pour situer une demande dans l'ensemble des projets.
---

# Mémoire

Tout est en Markdown dans le workspace :
- `memoire/contexte-global.md` : la carte (projets, mémoires, dernières conversations). Commence par elle.
- `projects/<p>/topics/<t>/conversations/*.md` : une conversation par fichier.
- `memoire/contextes/*.md` : les fusions. `memoire/importes/` : ChatGPT et Claude. `memoire/historique/` : les anciens états des memory.md.

Chaque projet a aussi `historique.md` (ce qui s'est passé, les décisions) et parfois `fiches/`.
Pour sauvegarder (« sauvegarde », « garde ça », fin d'un sujet) : suis `memoire/compactage.md`.

Cherche avec `grep -ril "mot" projects/*/topics/*/conversations memoire` puis ne lis que ce qui sert.

Commandes (le dossier `extensions/memoire` est à la racine du workspace ; `PY` = le Python du serveur :
`PY="$(dirname "$(readlink -f "$(command -v maxxing)")")/python"`, avec `MAXXING_STATE` du serveur et sans `PYTHONPATH`) :

    $PY extensions/memoire/api.py archive                          # met les fichiers à jour
    $PY extensions/memoire/api.py liste                            # les 40 dernières
    $PY extensions/memoire/api.py fusion A.md B.md --titre "Nom"   # un seul contexte
    $PY extensions/memoire/api.py importer [export.zip]            # ChatGPT ou Claude

Après une fusion, remplace le texte sous « Synthèse » par une vraie synthèse (où on en est, décidé, ouvert,
contradictions) et reporte le durable dans le memory.md du sujet. Ne réécris jamais les conversations.
