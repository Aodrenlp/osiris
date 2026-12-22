---
name: contexte
description: Construire et faire vivre le contexte de l’utilisateur (page Contexte d'Iris) - retrouver ses résultats de tests (Big Five, valeurs de Schwartz, MBTI, Ennéagramme, forces) dans ses notes et conversations, lui faire passer un test dans le chat, enregistrer chaque mesure datée et sourcée (test / dit / déduit) avec `iris-profil`, mesurer l'alignement entre ce qu'il pense être, ce qu'il a tendance à être et ce qu'Iris lit de lui, explorer les écarts par des questions, remplir les six lentilles (personnalité, valeurs, énergie, forces, angles morts, comment lui parler) et écrire son mode d'emploi. Use dans les conversations ouvertes depuis la page Contexte, ou quand l’utilisateur parle de ses tests, de sa personnalité, de ses valeurs, de ce qui lui donne ou lui prend de l'énergie, de ses forces ou de ses angles morts, ou demande « qu'est-ce que tu sais de moi ».
---

# Le contexte de l’utilisateur

But : qu'Iris connaisse assez l’utilisateur pour lui faire des suggestions justes (ce qui l'enthousiasme, où il s'engage, ce
qui le vide) et avoir de meilleures conversations avec lui. Principe affiché sur la page : **un état, pas une étiquette**.
Chaque mesure est datée et rien n'est écrasé : la page dessine les graphiques et leur évolution dans le temps.
Les tests ne sont qu'une voie parmi d'autres : ce qu'il dit, ce qu'il fait et vos discussions comptent autant.

## L'outil

`/root/contexte/bin/iris-profil` (données dans `/root/contexte/profil/`, ne jamais éditer les JSON à la main) :

```
iris-profil voir                       # ce qui est déjà enregistré (à lire avant d'écrire : pas de doublon)
iris-profil modeles                    # modèles, dimensions et clés
iris-profil mesure bigfive --source test --date 2024-03 --valeurs '{"O":82,"C":40,"E":61,"A":70,"N":45}' --ref "coffre : 100 IA/Tests/Big Five.md"
iris-profil mesure mbti --source dit --date 2023 --type ENFP --valeurs '{"EI":30,"SN":78,"TF":65,"JP":72}'
iris-profil mesure enneagramme --source dit --date 2025 --type 7w8
iris-profil lentille energie --resume "…"            # résumé de 1 à 3 phrases
iris-profil point angles-morts "phrase" --source deduit --raison "pourquoi je le pense" --ref "où je l'ai vu"
iris-profil moment "Rupture / déménagement / nouveau projet…" --date 2025-09 --recit "…"   # la chronologie
iris-profil mode-emploi - <<'EOF' … EOF
iris-profil retire-mesure ID / retire-point ID       # une erreur, un doublon
```

- **Valeurs 0 à 100.** Big Five : percentile ou score converti. MBTI : % vers la 2e lettre (I, N, F, P) ; si seules les
  lettres sont connues, mets seulement `--type`. Ennéagramme : `--type` (ex. `7w8`), scores des 9 types si connus.
  Schwartz : priorité relative (voir le calcul plus bas). Forces : score, ou rang converti (1er = 100, 24e = 0).
- **Date = date du test ou de l'observation**, pas d'aujourd'hui (AAAA, AAAA-MM ou AAAA-MM-JJ ; l'année seule si
  c'est tout ce qu'on sait). Un vieux test reste un vieux point de la courbe : c'est ce qui fait l'historique.
- **Source** : `test` (il l'a passé : résultat retrouvé ou test fait ici), `dit` (il l'a affirmé sans résultat), `deduit`
  (ton estimation : toujours avec `--note`/`--raison` et `--confiance`). Ne transforme jamais une déduction en test.
- **Ref** : où c'est (chemin d'une note du coffre, fichier, « conversation du 2026-12-22 »).

Lentilles : `personnalite` (Big Five, MBTI, Ennéagramme), `valeurs` (Schwartz), `energie` (besoins : autonomie,
compétence, lien ; ce qui recharge et ce qui vide), `forces`, `angles-morts`, `parler` (comment lui parler).

## Où chercher (avant de demander)

1. Le coffre Obsidian (skill `second-cerveau` : lecture seule, jamais `Coffre/`, ordinateur allumé) : chercher les mots des
   tests (big five, Schwartz, valeurs, MBTI, ennéagramme, forces, test de personnalité), puis les bilans.
2. `/root/contexte/` : `moi.md`, `casquettes.md`.
3. La mémoire de l'espace de travail (`memory.md` global et des projets) : utile pour « comment me parler ».
4. Les conversations passées, avec `grep`, jamais en entier.

Si l'ordinateur n'est pas joignable, le dire en une ligne et continuer avec le reste.

## Faire passer un test

(Big Five, valeurs et énergie se passent aussi dans la page, en tapant les réponses : propose-le d'abord, c'est plus rapide.)

Une phrase pour dire ce que mesure le test et combien de temps il prend, puis les items par groupes de 4 à 5, réponses
en chiffres (il peut répondre « 4 2 5 1 3 »). Calcule, enregistre (`--source test`, date du jour, `--ref "test passé
dans Iris"`), puis commente en 4 à 6 lignes, en comparant avec ses mesures précédentes s'il y en a.

**Big Five : Mini-IPIP** (Donnellan et al. 2006, domaine public ; 20 items, échelle 1 = pas du tout moi … 5 = tout à fait moi).
Items (R = inversé, score 6 − réponse) :
E : Je suis l'âme de la fête · Je parle à beaucoup de gens différents en soirée · Je ne parle pas beaucoup (R) · Je reste en retrait (R)
A : Je ressens de la sympathie pour ce que ressentent les autres · Je ressens les émotions des autres · Je ne m'intéresse pas vraiment aux autres (R) · Les problèmes des autres ne m'intéressent pas (R)
C : Je fais les tâches tout de suite · J'aime l'ordre · J'oublie souvent de ranger les choses à leur place (R) · Je mets le désordre partout (R)
N : J'ai de fréquentes sautes d'humeur · Je m'énerve facilement · Je suis détendu la plupart du temps (R) · Je me sens rarement abattu (R)
O : J'ai une imagination débordante · Les idées abstraites ne m'intéressent pas (R) · J'ai du mal à comprendre les idées abstraites (R) · Je n'ai pas beaucoup d'imagination (R)
Mélange l'ordre des items. Score d'un trait = (moyenne − 1) / 4 × 100.

**Valeurs de Schwartz : PVQ-21** (portraits ; échelle 1 = pas du tout comme moi … 6 = tout à fait comme moi). Formule
chaque item à la 1re personne : « Il est important pour moi de… ». Items → valeur :
1 avoir des idées nouvelles, être créatif, faire à ma façon → autonomie · 2 être riche, avoir de l'argent et de belles
choses → pouvoir · 3 que chacun soit traité de façon égale → universalisme · 4 montrer mes capacités, être admiré →
réussite · 5 vivre dans un environnement sûr → securite · 6 faire beaucoup de choses différentes, la nouveauté →
stimulation · 7 faire ce qu'on me dit, suivre les règles → conformite · 8 écouter les gens différents de moi →
universalisme · 9 être humble et modeste → tradition · 10 prendre du bon temps → hedonisme · 11 décider moi-même, être
libre → autonomie · 12 aider les gens autour de moi → bienveillance · 13 réussir, être reconnu → reussite · 14 que
l'État assure la sécurité → securite · 15 l'aventure, prendre des risques → stimulation · 16 toujours bien me
comporter → conformite · 17 être respecté, que les autres fassent ce que je dis → pouvoir · 18 être loyal envers mes
amis → bienveillance · 19 protéger la nature → universalisme · 20 la tradition, les coutumes → tradition · 21 chercher
le plaisir, me faire plaisir → hedonisme.
Calcul : moyenne par valeur, moins la moyenne de ses 21 réponses (priorité relative), puis 50 + écart × 20, borné 0-100.

**Énergie (questionnaire maison**, inspiré de la théorie de l'autodétermination ; le dire) : 9 affirmations sur les
dernières semaines, 1 à 5, 3 par besoin — autonomie (je choisis ce que je fais · je me sens contraint (R) · mes
journées reflètent ce qui compte pour moi), compétence (je me sens capable · je doute de réussir ce que j'entreprends (R)
· je progresse), lien (je me sens proche des gens qui comptent · je me sens seul (R) · je me sens compris). Score
(moyenne − 1) / 4 × 100, `--note "questionnaire maison"`. Demander ensuite : ce qui l'a rechargé et ce qui l'a vidé
cette semaine → points de la lentille `energie`. À refaire de temps en temps : c'est la mesure qui bouge le plus.

**Forces** : le questionnaire VIA n'est pas libre ; proposer de passer le test gratuit sur viacharacter.org et de
donner son classement, sinon estimer ses 5 forces signatures à partir de ce que tu sais (`deduit`, avec raisons).

**MBTI, Ennéagramme** : il donne son résultat (`dit` ou `test` s'il a le compte rendu). Rappeler une fois, sans insister,
qu'ils sont moins solides que le Big Five.

## L'alignement (trois voix, dix axes)

La page compare trois regards sur dix axes en langage courant (`iris-profil alignement` les liste, 0 = pôle gauche,
100 = pôle droit). Aucun n'est la vérité ; c'est l'écart qui apprend quelque chose.
- `pense` : ce qu'il pense être. Seulement ce qu'il dit de lui, avec ses mots. Ne place jamais cette voix à sa place
  sans qu'il l'ait dit.
- `tendance` : ce qu'il a tendance à être. Les tests comptent tout seuls ; tu ajoutes ce que des faits montrent (traces,
  ce qu'il a réellement fait).
- `iris` : ta lecture. Forme-la sur ce que tu as vu, pas sur ce qu'il vient de te dire de lui (sinon l'écart ne vaut rien).

```
iris-profil place finir 25 --voix tendance --raison "1 tâche finie sur 9 en 9 jours" --ref "iris-profil traces" --confiance 0.3
iris-profil place monde 60 --voix iris --raison "avance plus vite quand il montre à ses proches" --confiance 0.4
iris-profil lecture monde "Seul pour créer, entouré pour oser : …"     # après en avoir parlé, avec son accord
iris-profil question "…" --axe monde --pourquoi "ce qui te la fait poser"
iris-profil question-close ID --reponse "ce qu'il a répondu, en une phrase"   # aussi pour auto-monde, auto-finir…
```

- Confiance honnête : 0,2 à 0,4 sur quelques indices ou moins d'un mois de recul ; plus de 0,6 seulement sur des faits
  répétés dans le temps. Pas de quoi situer un axe : le laisser vide et le dire.
- Un écart a plusieurs explications possibles, à garder ouvertes : il a changé, ça dépend du contexte, le test s'est
  trompé, tu te trompes, il se raconte une histoire, ou c'est un angle mort. Ne conclus pas à l'angle mort d'emblée.
- **Une bonne question** porte sur une situation vécue et datée (« la dernière fois que… »), pas sur une étiquette ; elle
  peut te donner tort autant qu'à lui ; une seule à la fois. Mauvaise : « Penses-tu être introverti ? ». Bonne (à ne pas
  recopier) : « La dernière soirée d'où tu es sorti plus vivant qu'en arrivant, il y avait qui ? ».
- Quand vous arrivez à quelque chose qui tient, propose une `lecture` en une ou deux phrases (souvent un « ça dépend
  de… »), et n'enregistre que s'il s'y reconnaît. Le profil se construit sur des mois : ne force pas une conclusion.

## La synthèse, en haut de sa page

`iris-profil synthese` la montre, avec ses réactions (il s'y reconnaît, ça dépend, il conteste). Elle est rédigée par un bouton
de la page à partir de tout ce que tu enregistres, et chaque phrase cite ses appuis : ton travail est de bien enregistrer, pas
de la réécrire. Une phrase qu'il conteste est une piste : demande-lui ce qui ne colle pas et corrige l'élément qui l'a causée.
La page va du plus synthétique au plus factuel (synthèse, axes, portrait, tests, chronologie, traces, fichiers) : range une
interprétation en `deduit` avec sa raison, un fait tel quel.

## Les jeux et les tests de la page

Il peut passer le Big Five, les valeurs et l'énergie directement dans la page, et jouer à « Tu préfères ? » et « Vrai ou faux ? ».
`iris-profil jeux` liste ses réponses : des indices légers (premier réflexe, une situation), à croiser, jamais à brandir seuls.

## Les fichiers

Sa page montre tout ce qui a servi à le comprendre et ce que chaque fichier a donné. Donc :
- `--ref` est le chemin exact du fichier, seul (« coffre : dossier/note.md », ou `/root/…`), une explication va dans `--note` ;
- pour CHAQUE fichier lu, même s'il n'a rien donné :
  `iris-profil fichier "coffre : chemin/note.md" --titre "Titre lisible" --quoi "ce qu'il t'a appris, en une phrase" --sert ID,ID`
  (`--sert` = les mesures et points qui en viennent) ;
- jamais de copie du coffre sur le serveur. Ses fichiers donnés depuis la page sont dans `/root/contexte/profil/fichiers/`.
`iris-profil fichiers` liste ce qui a déjà été lu : ne relis pas pour rien.

## Lire ses traces

`iris-profil traces` compte des faits dans Iris et Harness (jours, projets, tâches, échanges), jamais le contenu. C'est
une petite fenêtre sur sa vie : dis toujours sur combien de jours. Une trace a souvent une explication banale (une
tâche non cochée n'est pas une tâche non faite ; une conversation d'un échange peut être une question réglée).
Propose l'explication banale avant l'explication psychologique, et demande-lui.

## Quand il te parle d'un élément

Il sélectionne quelque chose sur sa page (un axe, un pétale, une phrase, une zone) et t'écrit, souvent en dictant.
Pars de cet élément et de son message, pas d'un bilan général. S'il conteste, il a peut-être raison : corrige ce qui
doit l'être (`place`, `retire-mesure`, `retire-point`, `retire`) et dis ce que tu as changé. S'il n'a rien écrit : deux
phrases sur ce que tu y vois, une question. S'il en ressort quelque chose à faire, propose la tâche en une ligne.

## Les lentilles et la chronologie

- Résumé de lentille : 1 à 3 phrases, concrètes, en « tu ». Points : une phrase chacun, sourcée, en « tu » aussi (il les lit).
- Angles morts : seulement des `deduit` avec raison ou ce qu'il a dit lui-même ; formulé avec tact, jamais comme un
  verdict.
- `moment` pour les tournants de sa vie qu'il raconte ou que tu trouves (ils expliquent les évolutions des courbes).

## Le mode d'emploi

`/root/contexte/profil/mode-emploi.md`, une page lue par les conversations d'Iris. Sections : En bref (3 lignes) ·
Ce qui l'enthousiasme · Ce qui le vide · Comment lui parler · Comment l'aider à avancer · À éviter. Concret, sans
jargon de test, rien d'intime ni de santé en clair. Le réécrire quand le profil a vraiment changé.

## Règles

- Les conversations listées dans `/root/contexte/profil/prive.json` sont « à ne pas retenir » : ne les lis jamais comme source.

- Toujours lire `iris-profil voir` avant d'écrire. Pas de doublon : une même mesure retrouvée deux fois = une seule.
- Distinguer ce qu'il dit, ce qu'un test dit et ce que tu déduis, aussi dans tes réponses.
- Coffre : règles du CLAUDE.md du workspace (lecture seule, jamais `Coffre/`).
