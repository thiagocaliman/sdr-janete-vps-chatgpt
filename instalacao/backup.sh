#!/bin/sh
# Backup diário da AI PRO Janete: banco inteiro (pg_dumpall), arquivos do storage e configuração.
# Guarda os últimos 14 dias em /opt/janete/backups. Cron: /etc/cron.d/janete-backup (06:00 UTC = 03:00 Brasília).
# Propagar falhas do pg_dumpall mesmo que o gzip termine normalmente.
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -euo pipefail
umask 077
DEST=/opt/janete/backups
DATA=$(date -u +%Y-%m-%d_%H%M%S)-$$
TMP=$(mktemp -d "$DEST/.parcial.XXXXXXXX")
trap 'rm -rf "$TMP"' EXIT

# 1. banco: todas as bases e papéis. Se a cópia sair incompleta, o backup não é gravado.
docker exec supabase-db pg_dumpall -U supabase_admin | gzip -9 > "$TMP/banco.sql.gz"
gzip -t "$TMP/banco.sql.gz"
gzip -dc "$TMP/banco.sql.gz" | tail -5 | grep -q "PostgreSQL database cluster dump complete"

# 2. arquivos enviados (storage)
tar -czf "$TMP/storage.tar.gz" -C /opt/janete/supabase/volumes storage

# 3. configuração (contém chaves: a pasta de backups é só do root)
CONFIG=""
for f in opt/janete/codigo/REVISAO opt/janete/app.env opt/janete/build.env opt/janete/instalacao.env opt/janete/supabase/.env \
  opt/janete/supabase/docker-compose.yml opt/janete/supabase/docker-compose.override.yml \
  opt/janete/supabase/volumes/api etc/nginx/sites-available/janete.conf; do
  [ -e "/$f" ] && CONFIG="$CONFIG $f"
done
# shellcheck disable=SC2086
tar -czf "$TMP/config.tar.gz" -C / $CONFIG

# 4. O cofre precisa da mesma trava do app. Não arquivar arquivos temporários ou travas.
COFRE=/opt/janete/chatgpt
COD=${JANETE_CODIGO_BACKUP:-/opt/janete/codigo}
set -- banco.sql.gz storage.tar.gz config.tar.gz
if [ -e "$COFRE/cofre.enc" ] || [ -e "$COFRE/chave" ]; then
  docker run --rm --user 0:0 --network none --hostname "$(hostname)" \
    -v "$COD:/codigo:ro" -v "$COFRE:/cofre" -v "$TMP:/saida" -w /codigo \
    oven/bun:1.3.14 bun --no-env-file scripts/chatgpt-cofre.ts backup /cofre /saida/chatgpt
  [ -s "$TMP/chatgpt/backup.json" ] && [ -s "$TMP/chatgpt/chave" ] && [ -s "$TMP/chatgpt/cofre.enc" ] || exit 1
  set -- "$@" chatgpt
elif grep -q '^JANETE_CHATGPT_DIR=.' /opt/janete/app.env; then
  echo "Backup interrompido. O cofre configurado está ausente." >&2
  exit 1
fi
tar -cf "$TMP/completo.tar" -C "$TMP" "$@"
mv "$TMP/completo.tar" "$DEST/janete-$DATA.tar"

# guarda 14 dias
find "$DEST" -maxdepth 1 -name "janete-*.tar" -mtime +13 -delete
echo "$(date -u +%FT%TZ) ok janete-$DATA.tar $(du -h "$DEST/janete-$DATA.tar" | cut -f1)"
