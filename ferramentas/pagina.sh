#!/bin/bash
# Põe a versão compilada no ramo gh-pages, de onde o GitHub Pages a serve. Uso: npm run build && bash ferramentas/pagina.sh
# O ramo tem sempre um só commit, para o repositório não crescer 80 MB de cada vez.
set -e
cd "$(dirname "$0")/.."
[ -f dist/index.html ] || { echo "Falta compilar: npm run build"; exit 1; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
export GIT_INDEX_FILE="$T/index"
touch "$T/vazio"
git --work-tree=dist add -A -f .
git update-index --add --cacheinfo "100644,$(git hash-object -w "$T/vazio"),.nojekyll"
C=$(git commit-tree "$(git write-tree)" -m "Jogo compilado a partir de $(git rev-parse --short HEAD)")
git push --force origin "$C:refs/heads/gh-pages"
