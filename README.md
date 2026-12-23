# Osiris

Ta vie au centre, l'IA autour. Osiris est un système en deux pièces : un coffre Obsidian qui t'appartient (le cœur) et un
harnais d'IA sur ton serveur qui agit autour de lui (la couche, ce dépôt). Présentation et installation du cœur :
https://cam.aodrenlepesquer.fr

**Pré-version.** Basée sur [Harness Maxxing](https://github.com/makushingu/harness-maxxing) (AGPL-3.0) ; projet
indépendant, non affilié. Voir `MODIFIED.md`. Ce dépôt s'appelle encore `iris-harnais`, du premier nom du projet.

## Installer (serveur Ubuntu 24.04 neuf, en root)

```bash
curl --proto '=https' --tlsv1.2 -fsSL https://raw.githubusercontent.com/Aodrenlp/iris-harnais/main/install.sh | bash
git clone --depth 1 https://github.com/Aodrenlp/iris-harnais /tmp/osiris && bash /tmp/osiris/iris-pack/installer.sh
```

L'interface est en français. L'installation complète sur un serveur neuf n'a pas encore été éprouvée par un tiers :
signale ce qui bloque.
