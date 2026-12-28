#!/usr/bin/env bash
# Installe Osiris sur ce Mac ou ce Linux (sans VPS, sans sudo si tu n'es pas root).
#   curl -fsSL https://raw.githubusercontent.com/Aodrenlp/osiris/main/installer-osiris.sh | bash
# Osiris répond ensuite sur http://127.0.0.1:8787, sur cet ordinateur seulement.
set -euo pipefail
export REPO="${REPO:-Aodrenlp/osiris}" BRANCH="${BRANCH:-main}"
case "$(uname -s)" in
  Darwin) f=install-macos.sh ;;
  Linux)  f=install.sh; [ "$(id -u)" = 0 ] && export ACCESS="${ACCESS:-local}" ;;
  *) echo "Système non géré. Sous Windows : installer-osiris.ps1" >&2; exit 1 ;;
esac
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
curl --proto '=https' --tlsv1.2 -fsSL "https://raw.githubusercontent.com/$REPO/$BRANCH/$f" -o "$tmp/$f"
bash "$tmp/$f"
