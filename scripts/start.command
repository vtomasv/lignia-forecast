#!/bin/zsh
cd "$(dirname "$0")/.." || exit 1
if ! command -v node >/dev/null 2>&1; then
  if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
    source "$HOME/.nvm/nvm.sh"
  fi
fi
if ! command -v node >/dev/null 2>&1; then
  print 'Necesitas Node.js 22 o superior para iniciar Lignia.'
  print 'Instálalo desde https://nodejs.org y vuelve a abrir este archivo.'
  read -k 1 '?Presiona una tecla para cerrar…'
  exit 1
fi
if [[ ! -d node_modules ]]; then
  print 'Instalando los componentes de Lignia por primera vez…'
  npm install || exit 1
fi
npm start
