#!/bin/bash
# Installe Osiris en entier sur un serveur Ubuntu 24.04 neuf, en root :
#   curl -fsSL https://raw.githubusercontent.com/Aodrenlp/iris-harnais/main/osiris.sh | bash
# 1. le harnais (install.sh : il pose ses questions et finit par un lien à ouvrir) ;
# 2. l'applications « Connexions » et « Mémoire », skills d'Osiris (iris-pack/). Peut être relancé sans rien perdre.
set -euo pipefail
main() {
  [ "$(id -u)" = 0 ] || { echo "À lancer en root : sudo -i, puis la même commande."; exit 1; }
  command -v curl >/dev/null || { apt-get update -q && apt-get install -y -q curl ca-certificates; }
  local t; t="$(mktemp -d)"
  curl --proto '=https' --tlsv1.2 -fsSL https://raw.githubusercontent.com/Aodrenlp/iris-harnais/main/install.sh -o "$t/install.sh"
  bash "$t/install.sh" "$@"
  rm -rf "$t"
  case " $* " in *" --check "*|*" --help "*|*" -h "*|*" --uninstall "*) return 0 ;; esac
  bash "${INSTALL_DIR:-/opt/claude-maxxing}/iris-pack/installer.sh" "${WORKSPACE:-/root/maxxing}"
}
main "$@"
