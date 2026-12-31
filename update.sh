#!/usr/bin/env bash
# Uso: APP_PASSWORD=... ./update.sh [--change-password] <novo-data.json> ["mensagem de commit"]
# Recifra os dados (reutiliza o salt, salvo --change-password), faz commit só de
# data.enc.json e publica. O JSON em claro tem de estar fora desta pasta.
# --new-salt continua aceite como alias de --change-password.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(pwd)"
[ -n "${APP_PASSWORD:-}" ] || { echo "Falta APP_PASSWORD no ambiente" >&2; exit 2; }
ENC_FLAGS=()
if [ "${1:-}" = "--new-salt" ] || [ "${1:-}" = "--change-password" ]; then ENC_FLAGS+=(--change-password); shift; fi
[ -f "${1:-}" ] || { echo "Uso: ./update.sh [--change-password] <novo-data.json> [mensagem]" >&2; exit 2; }

IN="$(realpath "$1")"
case "$IN" in
  "$ROOT"|"$ROOT"/*)
    echo "O JSON em claro tem de ficar fora do repositório (pasta $ROOT)." >&2
    exit 2
    ;;
esac

node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$IN"

TMP="$(mktemp "${TMPDIR:-/tmp}/gastos-check.XXXXXX")"
chmod 600 "$TMP"
cleanup() { rm -f "$TMP"; }
trap cleanup EXIT INT TERM

node encrypt.mjs "${ENC_FLAGS[@]}" "$IN" data.enc.json
# verifica que decifra bem; o temporário é apagado mesmo se o processo for interrompido
node decrypt.mjs data.enc.json "$TMP" >/dev/null
git add -- data.enc.json
git -c user.name="Gastos Bot" -c user.email="gastos@localhost" commit -qm "${2:-Atualização de dados}" || echo "(sem alterações)"
if git remote | grep -q .; then git push -q && echo "Publicado via git push."; else echo "Sem remoto git: publicar a pasta $(pwd) no alojamento escolhido (ver README)."; fi
