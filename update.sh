#!/usr/bin/env bash
# Uso: APP_PASSWORD=... ./update.sh <novo-data.json> ["mensagem de commit"]
# Recifra os dados, faz commit e (se houver remoto git configurado) publica.
set -euo pipefail
cd "$(dirname "$0")"
[ -n "${APP_PASSWORD:-}" ] || { echo "Falta APP_PASSWORD no ambiente" >&2; exit 2; }
[ -f "${1:-}" ] || { echo "Uso: ./update.sh <novo-data.json> [mensagem]" >&2; exit 2; }
node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$1"
node encrypt.mjs "$1" data.enc.json
# verifica que decifra bem
node decrypt.mjs data.enc.json /tmp/.gastos-check.json >/dev/null && rm -f /tmp/.gastos-check.json
git add -A >/dev/null
git -c user.name="Gastos Bot" -c user.email="gastos@localhost" commit -qm "${2:-Atualização de dados}" || echo "(sem alterações)"
if git remote | grep -q .; then git push -q && echo "Publicado via git push."; else echo "Sem remoto git: publicar a pasta $(pwd) no alojamento escolhido (ver README)."; fi
