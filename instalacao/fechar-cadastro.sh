#!/bin/sh
# Roda a cada minuto pelo /etc/cron.d/janete-cadastro enquanto a instalação não tem dono.
# Quando a 1ª conta é criada na tela (o gatilho do banco a torna admin), este script:
#   1. fecha o cadastro público (os outros entram só por convite, na tela Equipe);
#   2. liga essa conta como dona do plano ChatGPT (dono.py, sem pedir nada);
#   3. religa o app para ele ler a configuração nova;
#   4. apaga o próprio agendamento.
# Nunca mostra e-mail, senha ou chave. Se algo falhar, tenta de novo no minuto seguinte.
set -eu
BASE=/opt/janete
SB="$BASE/supabase"
exec 9>"$BASE/.cadastro.lock"
flock -n 9 || exit 0
agora() { date -u +%FT%TZ; }
sql() { docker exec supabase-db psql -X -U supabase_admin -d postgres -tAc "$1"; }

ADMINS="$(sql "select string_agg(user_id::text, ' ') from public.membros where ativo and papel = 'admin'" 2>/dev/null || true)"
[ -n "$ADMINS" ] || exit 0
case "$ADMINS" in
  *" "*) echo "$(agora) mais de um admin: a dona precisa ser ligada pelo instalador"; exit 1 ;;
esac

# 1. fecha o cadastro e espera o Auth confirmar
sed -i 's|^DISABLE_SIGNUP=.*|DISABLE_SIGNUP=true|' "$SB/.env"
grep -q '^DISABLE_SIGNUP=true$' "$SB/.env" || printf 'DISABLE_SIGNUP=true\n' >> "$SB/.env"
(cd "$SB" && docker compose up -d auth >/dev/null 2>&1)
CHAVE="$(grep '^SERVICE_ROLE_KEY=' "$SB/.env" | head -1 | cut -d= -f2-)"
FECHADO=0
for i in $(seq 1 30); do
  if curl --noproxy '*' -fs -H "apikey: $CHAVE" http://127.0.0.1:8000/auth/v1/settings 2>/dev/null |
       grep -q '"disable_signup":true'; then FECHADO=1; break; fi
  sleep 2
done
[ "$FECHADO" = "1" ] || { echo "$(agora) o Auth não confirmou o cadastro fechado"; exit 1; }
echo "$(agora) cadastro fechado: a dona do app já tem conta"

# 2. liga a dona ao plano ChatGPT (o dono.py recusa troca de dono e conta que não é admin)
if ! grep -qx "JANETE_CHATGPT_OWNER_ID=$ADMINS" "$BASE/app.env"; then
  JANETE_CHATGPT_OWNER_ID="$ADMINS" python3 -B "$BASE/codigo/instalacao/dono.py" </dev/null >/dev/null ||
    { echo "$(agora) o vínculo da dona foi recusado"; exit 1; }
fi

# 3. religa o app com as mesmas opções do ativar.sh (o --env-file só é lido na criação)
IMG="${JANETE_NODE_IMG:?o agendamento informa a imagem do app}"
docker rm -f janete-app >/dev/null 2>&1 || true
docker run -d --name janete-app --restart unless-stopped --network host --user 0:0 \
    --cap-drop ALL --security-opt no-new-privileges --read-only --tmpfs /tmp:rw,nosuid,nodev \
    --env-file "$BASE/app.env" -v "$BASE/app-atual:/srv:ro" \
    -v "$BASE/chatgpt:/var/lib/janete/chatgpt" -w /srv "$IMG" node server/index.mjs >/dev/null
for i in $(seq 1 30); do
  curl --noproxy '*' -fs -o /dev/null http://127.0.0.1:3010/entrar && break
  sleep 2
done
curl --noproxy '*' -fs -o /dev/null http://127.0.0.1:3010/entrar ||
  { echo "$(agora) o app não respondeu depois de religar"; exit 1; }
echo "$(agora) dona ligada ao plano ChatGPT e app religado"

# 4. trabalho feito
rm -f /etc/cron.d/janete-cadastro
