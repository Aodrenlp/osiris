#!/bin/bash
# Ajoute à un Osiris installé les applications « Connexions » et « Mémoire » et leurs skills (à lancer en root).
#   bash installer.sh [dossier de travail, par défaut /root/maxxing]
set -eu
HERE="$(cd "$(dirname "$0")" && pwd)"; WS="${1:-/root/maxxing}"
[ -d "$WS/projects" ] || { echo "Dossier de travail introuvable : $WS"; exit 1; }
C="${CONTEXTE_DIR:-/root/contexte}"
mkdir -p "$WS/extensions/connexions" "$WS/extensions/memoire" "$WS/.claude/skills" "$C/bin"
for f in "$HERE"/extensions/connexions/*; do
  [ "$(basename "$f")" = archives.json ] && [ -f "$WS/extensions/connexions/archives.json" ] && continue   # garde tes archives
  cp "$f" "$WS/extensions/connexions/"
done
cp "$HERE"/extensions/memoire/* "$WS/extensions/memoire/"
cp -r "$HERE/skills/." "$WS/.claude/skills/"
[ ! -f "$C/bin/contexte_lib.py" ] || cp -p "$C/bin/contexte_lib.py" "$C/bin/contexte_lib.py.avant-$(date +%Y%m%d-%H%M%S)"
cp "$HERE/bin/"* "$C/bin/"; chmod +x "$C/bin/iris-google"
MAXXING_STATE="${STATE_DIR:-/var/lib/claude-maxxing}" "${INSTALL_DIR:-/opt/claude-maxxing}/server/.venv/bin/python" "$WS/extensions/memoire/api.py" brancher \
  || echo "La mémoire se branchera à la première ouverture de la page Mémoire."
echo "Osiris est prêt. Ouvre le lien affiché par l’installation (perdu ? maxxing setup-link)."
