#!/bin/bash
# Ajoute à une Iris installée les applications « Moi » et « Connexions » (à lancer en root, depuis ce dossier).
#   bash installer.sh [dossier de travail, par défaut /root/maxxing]
set -eu
HERE="$(cd "$(dirname "$0")" && pwd)"; WS="${1:-/root/maxxing}"
[ -d "$WS/projects" ] || { echo "Dossier de travail introuvable : $WS"; exit 1; }
C="${CONTEXTE_DIR:-/root/contexte}"
mkdir -p "$WS/extensions" "$WS/.claude/skills" "$C/bin" "$C/profil" "$WS/projects/moi/topics/contexte"
cp -r "$HERE/extensions/." "$WS/extensions/"
cp -r "$HERE/skills/." "$WS/.claude/skills/"
[ -z "$(ls "$C/bin")" ] || cp -rp "$C/bin" "$C/bin.avant-$(date +%Y%m%d-%H%M%S)"   # garde l’ancienne version
cp -rp "$HERE/bin/." "$C/bin/"
[ -f "$WS/projects/moi/CLAUDE.md" ] || printf '# Moi\nL’app « Moi » : psychographie et conversations personnelles.\n\n@memory.md\n' > "$WS/projects/moi/CLAUDE.md"
for d in "$WS/projects/moi" "$WS/projects/moi/topics/contexte"; do [ -f "$d/memory.md" ] || echo "# memory" > "$d/memory.md"; done
[ -f "$WS/projects/moi/topics/contexte/CLAUDE.md" ] || cp "$HERE/moi/CLAUDE.md" "$WS/projects/moi/topics/contexte/CLAUDE.md"
echo "Fait. Recharge Iris : « Connexions » et « Moi » sont dans la barre."
