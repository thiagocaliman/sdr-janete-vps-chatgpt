#!/usr/bin/env bash
# Instalador da AI PRO Janete. O empacotador fixa nele o commit e o hash do pacote ao lado.
# Rode junto do janete.tar.gz da mesma versão. --verificar só confere o pacote e não instala nada.
set -euo pipefail
REVISAO='@COMMIT_JANETE@'
RESUMO='@DIGEST_JANETE@'
BASE=/opt/janete
SUPABASE_COMMIT="a1538e957b0b25c05e54f8779dc6847c9a3f06cb"
NODE_IMG="node:22.22-bookworm"
BUN_IMG="oven/bun:1.3.14"

passo() { printf '\n\033[1;38;5;202m==> %s\033[0m\n' "$*"; }
ok() { printf '    \033[32mok\033[0m %s\n' "$*"; }
falha() { printf '\n\033[1;31mErro:\033[0m %s\n' "$*" >&2; exit 1; }
perguntar() {
  # A leitura interativa exige um terminal privado.
  local texto="$1" var="$2" resposta=""
  if (: < /dev/tty) 2>/dev/null; then read -r -p "$texto" resposta < /dev/tty || true; fi
  printf -v "$var" '%s' "$resposta"
}

[[ "$REVISAO" =~ ^[0-9a-f]{40}$ && "$RESUMO" =~ ^[0-9a-f]{64}$ ]] ||
  falha "use o instalador gerado por python3 scripts/empacotar.py, acompanhado do seu pacote."
[ "$#" -eq 0 ] || { [ "$#" -eq 1 ] && [ "$1" = "--verificar" ]; } || falha "argumento desconhecido."
[ -z "${JANETE_REPO_URL:-}${JANETE_REPO_BRANCH:-}${JANETE_PASTA_CODIGO:-}" ] ||
  falha "esta versão aceita somente o pacote fixado. Remova as opções antigas de origem."
PACOTE="$(cd -P -- "$(dirname -- "$0")" && pwd)/janete.tar.gz"
verificar_pacote() {
  local hash
  [ -f "$1" ] && [ ! -L "$1" ] || falha "pacote ausente ou inválido."
  if command -v sha256sum >/dev/null; then hash="$(sha256sum < "$1")"
  else hash="$(shasum -a 256 < "$1")"; fi
  [ "${hash%% *}" = "$RESUMO" ] || falha "SHA-256 divergente. Nenhuma versão foi instalada."
  tar -tzf "$1" >/dev/null || falha "pacote ilegível."
}
verificar_pacote "$PACOTE"
ok "Pacote íntegro da Janete, commit $REVISAO"
if [ "${1:-}" = "--verificar" ]; then exit 0; fi

[ "$(id -u)" -eq 0 ] || falha "rode como root (no Web Console da Hostinger você já é root)."
. /etc/os-release 2>/dev/null || true
# Ubuntu 24.04 ou mais recente (26.04, 26.10...). Tudo que a Janete compila e roda fica em
# contêineres com versões fixas; do sistema ela só usa Docker, nginx, certbot e cron.
UBUNTU_TESTADOS="24.04 26.04"
[ "${ID:-}" = "ubuntu" ] && [[ "${VERSION_ID:-}" =~ ^[0-9]+\.[0-9]+$ ]] &&
  dpkg --compare-versions "$VERSION_ID" ge 24.04 ||
  falha "este instalador é para Ubuntu 24.04 ou mais recente (esta VPS tem ${PRETTY_NAME:-outro sistema}). Na Hostinger, troque o sistema da VPS para o Ubuntu mais recente e rode de novo."
case " $UBUNTU_TESTADOS " in
  *" $VERSION_ID "*) ok "Ubuntu $VERSION_ID" ;;
  *) ok "Ubuntu $VERSION_ID (versão mais nova que a dos testes da AI PRO, ${UBUNTU_TESTADOS// /, }; a instalação segue normalmente)" ;;
esac

# As portas 80 e 443 precisam estar livres ou com o nginx (outro proxy, como Caddy ou Traefik, conflita).
OCUPADAS="$( (ss -ltnpH 2>/dev/null || true) | awk '$4 ~ /:(80|443)$/' | grep -v '"nginx"' || true)"
if [ -n "$OCUPADAS" ]; then
  printf '%s\n' "$OCUPADAS" >&2
  falha "as portas 80 ou 443 já estão em uso por outro programa (acima). A Janete usa o nginx nessas portas: use uma VPS separada ou libere as portas."
fi

# ---------------------------------------------------------------- 1. perguntas
passo "Configuração"
DOMINIO="${JANETE_DOMINIO:-}"
EMAIL="${JANETE_EMAIL:-}"
if [ -f "$BASE/instalacao.env" ]; then
  # reinstalação: reaproveita o que já foi respondido
  . "$BASE/instalacao.env"
fi
[ -n "$DOMINIO" ] || perguntar "Domínio do app (ex.: janete.seudominio.com.br): " DOMINIO
DOMINIO="$(printf '%s' "$DOMINIO" | tr -d '[:space:]' | sed -E 's#^https?://##; s#/.*$##' | tr 'A-Z' 'a-z')"
[[ "$DOMINIO" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || falha "domínio inválido."
SEM_HTTPS="${JANETE_SEM_HTTPS:-0}"
[ "$SEM_HTTPS" = "1" ] || [ -n "$EMAIL" ] || perguntar "Seu e-mail (para o certificado HTTPS): " EMAIL
if [ "$SEM_HTTPS" = "1" ]; then URL="http://$DOMINIO"; else URL="https://$DOMINIO"; fi
[ "$SEM_HTTPS" = "1" ] || [ -n "$EMAIL" ] || falha "informe o e-mail para o certificado HTTPS."
[ ! -L "$BASE" ] || falha "a pasta de instalação não pode ser um link."
install -d -m 700 "$BASE"
umask 077
exec 9>"$BASE/.instalacao.lock"
flock -n 9 || falha "outra instalação já está em andamento."
printf 'DOMINIO=%q\nEMAIL=%q\n' "$DOMINIO" "$EMAIL" > "$BASE/instalacao.env"
umask 022
ok "app em $URL"

# ---------------------------------------------------------------- 2. pacotes
passo "Instalando os programas (Docker, nginx, certbot)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git openssl python3 cron nginx certbot python3-certbot-nginx >/dev/null
# Docker do próprio Ubuntu; se a versão do sistema não tiver o pacote, usa o repositório oficial do Docker.
docker_oficial() {
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' \
    "$(dpkg --print-architecture)" "${UBUNTU_CODENAME:-$VERSION_CODENAME}" > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
}
if ! command -v docker >/dev/null 2>&1; then
  apt-get install -y -qq docker.io docker-compose-v2 >/dev/null 2>&1 || docker_oficial ||
    falha "o Docker não pôde ser instalado nesta versão do Ubuntu."
fi
docker compose version >/dev/null 2>&1 || apt-get install -y -qq docker-compose-v2 >/dev/null 2>&1 ||
  apt-get install -y -qq docker-compose-plugin >/dev/null 2>&1 || falha "o docker compose não pôde ser instalado."
systemctl enable --now docker >/dev/null 2>&1 || service docker start >/dev/null 2>&1 || true
if ! docker info >/dev/null 2>&1; then
  # servidor sem systemd: liga o Docker direto
  (nohup dockerd >/var/log/dockerd.log 2>&1 &)
  for i in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 2; done
fi
docker info >/dev/null 2>&1 || falha "o Docker não respondeu."
ok "Docker $(docker version --format '{{.Server.Version}}'), nginx e certbot"

# ---------------------------------------------------------------- 3. código
passo "Preparando o código verificado"
TRABALHO="$(mktemp -d "$BASE/.preparo.XXXXXXXX")"
trap 'rm -rf -- "$TRABALHO"' EXIT
cp "$PACOTE" "$TRABALHO/pacote.tar.gz"
verificar_pacote "$TRABALHO/pacote.tar.gz"
COD="$TRABALHO/codigo"
mkdir "$COD"
tar --no-same-owner -xzf "$TRABALHO/pacote.tar.gz" -C "$COD"
printf '%s\n' "$REVISAO" > "$COD/REVISAO"
[ ! -L "$BASE/chatgpt" ] && [ ! -L "$BASE/app.env" ] || falha "caminho privado inválido."
if [ -d "$BASE/app-atual" ] && [ -f "$BASE/app.env" ] && grep -q '^JANETE_CHATGPT_DIR=.' "$BASE/app.env"; then
  [ -s "$BASE/chatgpt/cofre.enc" ] && [ -s "$BASE/chatgpt/chave" ] ||
    falha "o cofre configurado está ausente ou incompleto. Confira o backup antes de continuar."
fi
[ ! -L "$BASE/backups" ] && [ ! -L "$BASE/app-atual" ] && [ ! -L "$BASE/codigo" ] ||
  falha "um caminho de instalação aponta para fora da pasta esperada."
install -d -m 700 "$BASE/chatgpt" "$BASE/backups"
if [ -f "$BASE/app.env" ]; then
  if grep -Eq '^JANETE_CHATGPT_DIR=.+$' "$BASE/app.env" &&
     ! grep -qx 'JANETE_CHATGPT_DIR=/var/lib/janete/chatgpt' "$BASE/app.env"; then
    falha "há um cofre em outro caminho. Preserve-o e confira a migração antes de atualizar."
  fi
  [ ! -f "$BASE/chatgpt/cofre.enc" ] || [ -f "$BASE/chatgpt/chave" ] ||
    falha "cofre incompleto. Preserve o diretório e confira o backup."
fi
# Um backup de atualização deve usar o utilitário do pacote novo, mesmo no primeiro upgrade.
if [ -d "$BASE/app-atual" ]; then
  [ -s "$BASE/app.env" ] && [ -s "$BASE/supabase/.env" ] || falha "configuração incompleta. Restaure o backup."
  docker pull -q "$BUN_IMG" >/dev/null
  JANETE_CODIGO_BACKUP="$COD" sh "$COD/instalacao/backup.sh" ||
    falha "backup antes da atualização falhou. Confira o banco, o storage e o cofre."
fi

# ---------------------------------------------------------------- 4. Supabase
passo "Preparando o Supabase"
SB="$BASE/supabase"
if [ ! -f "$SB/docker-compose.yml" ]; then
  TMP="$(mktemp -d)"
  git clone -q --filter=blob:none --no-checkout https://github.com/supabase/supabase.git "$TMP/supabase"
  git -C "$TMP/supabase" sparse-checkout set docker >/dev/null
  git -C "$TMP/supabase" checkout -q "$SUPABASE_COMMIT"
  mkdir -p "$SB"; cp -a "$TMP/supabase/docker/." "$SB/"; rm -rf "$TMP"
  ok "Supabase baixado (versão fixa)"
fi
cp "$COD/instalacao/supabase-override.yml" "$SB/docker-compose.override.yml"

definir() { # definir CHAVE valor  (no .env do Supabase)
  local k="$1" v="$2"
  if grep -q "^$k=" "$SB/.env"; then sed -i "s|^$k=.*|$k=$v|" "$SB/.env"; else printf '%s=%s\n' "$k" "$v" >> "$SB/.env"; fi
}
if [ ! -f "$SB/.env" ]; then
  cp "$SB/.env.example" "$SB/.env"
  (cd "$SB" && sh utils/generate-keys.sh --update-env >/dev/null && sh utils/add-new-auth-keys.sh --update-env >/dev/null)
  chmod 600 "$SB/.env"
  # Instalação nova: o cadastro abre só até a 1ª conta (ela vira a dona). O fechar-cadastro.sh
  # fecha logo depois. Numa reinstalação, o que já estava fechado continua fechado.
  definir DISABLE_SIGNUP "false"
  ok "chaves do Supabase geradas"
fi
definir COMPOSE_FILE "docker-compose.yml:docker-compose.override.yml"
definir SUPABASE_PUBLIC_URL "$URL"
definir API_EXTERNAL_URL "$URL/auth/v1"
definir SITE_URL "$URL"
definir ADDITIONAL_REDIRECT_URLS "$URL/**"
definir POOLER_TENANT_ID "janete"
definir ENABLE_EMAIL_AUTOCONFIRM "true"

ler() { grep "^$1=" "$SB/.env" | head -1 | cut -d= -f2-; }
ANON_KEY="$(ler ANON_KEY)"; SERVICE_KEY="$(ler SERVICE_ROLE_KEY)"
[ -n "$ANON_KEY" ] && [ -n "$SERVICE_KEY" ] || falha "as chaves do Supabase não foram geradas."

passo "Ligando o Supabase (a 1ª vez baixa as imagens e leva alguns minutos)"
(cd "$SB" && docker compose pull -q >/dev/null 2>&1 || true)
(cd "$SB" && docker compose up -d >/dev/null 2>&1)
for i in $(seq 1 90); do
  docker exec supabase-db pg_isready -U postgres -h localhost >/dev/null 2>&1 && break
  sleep 2
done
docker exec supabase-db pg_isready -U postgres -h localhost >/dev/null 2>&1 || falha "o banco não subiu."
# o Supabase termina as migrações internas dele depois do banco aceitar conexão
for i in $(seq 1 60); do
  docker exec supabase-db psql -U supabase_admin -d postgres -tAc "select 1 from pg_namespace where nspname='storage'" 2>/dev/null | grep -q 1 \
    && docker exec supabase-db psql -U supabase_admin -d postgres -tAc "select 1 from pg_tables where schemaname='storage' and tablename='buckets'" 2>/dev/null | grep -q 1 \
    && break
  sleep 3
done
[ -n "$(docker exec supabase-db psql -X -U supabase_admin -d postgres -tAc "select to_regclass('storage.buckets')")" ] ||
  falha "o Supabase não concluiu as migrações de storage."
ok "Supabase no ar"

# ---------------------------------------------------------------- 5. compilação antes da migração
passo "Compilando o app (leva alguns minutos)"
umask 077
cat > "$BASE/build.env" <<EOF
VITE_SUPABASE_URL=$URL
VITE_SUPABASE_PUBLISHABLE_KEY=$ANON_KEY
VITE_SUPABASE_PROJECT_ID=janete
EOF
if [ ! -f "$BASE/app.env" ]; then
  cat > "$BASE/app.env" <<EOF
NODE_ENV=production
HOST=127.0.0.1
PORT=3010
SUPABASE_URL=$URL
SUPABASE_PUBLISHABLE_KEY=$ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=$SERVICE_KEY
JANETE_ENVIO_LIBERADO=sim
JANETE_WEBHOOK_LIBERADO=sim
JANETE_MOTOR_LIGADO=sim
EOF
fi
docker pull -q "$BUN_IMG" >/dev/null
docker pull -q "$NODE_IMG" >/dev/null
docker run --rm --user 0:0 -v "$COD:/app" -w /app "$BUN_IMG" bun install --frozen-lockfile >/dev/null 2>&1 ||
  falha "as dependências fixadas não puderam ser instaladas."
docker run --rm --env-file "$BASE/build.env" -v "$COD:/app" -w /app "$NODE_IMG" \
  node node_modules/vite/bin/vite.js build >/dev/null 2>&1 || falha "a compilação do app falhou."
[ -f "$COD/.output/server/index.mjs" ] || falha "a compilação do app falhou."

# ---------------------------------------------------------------- 6. banco
passo "Aplicando o esquema em transação"
JA_TEM="$(docker exec supabase-db psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -tAc \
  "select case when to_regclass('public.mensagens') is not null then 'sim' else 'nao' end")"
ARQUIVOS=()
preparar_cofre() {
  docker run --rm --network none --user 0:0 --hostname "$(hostname)" \
    -v "$COD:/codigo:ro" -v "$BASE/chatgpt:/cofre" -e JANETE_CHATGPT_DIR=/cofre \
    -w /codigo "$BUN_IMG" bun --no-env-file scripts/chatgpt-credenciais.ts preparar-host >/dev/null ||
    falha "o cofre não pôde ser validado. Verifique permissões e travas."
}
VINCULADO=0
if [ "$JA_TEM" = "nao" ]; then
  [ ! -d "$BASE/app-atual" ] || falha "o banco da instalação anterior não foi localizado."
  ARQUIVOS+=("$COD/banco/01-estrutura.sql")
elif [ "$JA_TEM" = "sim" ]; then
  # Na atualização, uma conta inválida não deve deixar o app anterior com o SQL novo.
  # Sem dona ligada ainda (a 1ª conta não foi criada), quem liga é o fechar-cadastro.sh.
  if grep -Eq '^JANETE_CHATGPT_OWNER_ID=.+$' "$BASE/app.env" 2>/dev/null; then
    python3 -B "$COD/instalacao/dono.py" </dev/null || falha "o dono não foi confirmado. Migração cancelada."
  fi
  preparar_cofre
  VINCULADO=1
else falha "não foi possível identificar o banco."; fi
ARQUIVOS+=("$COD/banco/02-inicio.sql" "$COD/instalacao/conferir-banco.sql")
umask 077
# -f - faz o psql proteger todo o fluxo com --single-transaction.
cat "${ARQUIVOS[@]}" > "$TRABALHO/migracao.sql"
if [ "$SEM_HTTPS" != "1" ]; then
  printf "\nupdate public.motor set url = '%s' where id is true;\n" "$URL" >> "$TRABALHO/migracao.sql"
fi
docker exec -i supabase-db psql -X -U supabase_admin -d postgres -q -v ON_ERROR_STOP=1 \
  --single-transaction -f - < "$TRABALHO/migracao.sql" >/dev/null 2>"$TRABALHO/erro.log" || {
    install -m 600 "$TRABALHO/erro.log" "$BASE/ultimo-erro-banco.log"
    falha "falha na transação do banco. Confira o log privado em $BASE/ultimo-erro-banco.log."
  }
rm -f "$BASE/ultimo-erro-banco.log"
(cd "$SB" && docker compose restart rest >/dev/null 2>&1)
ok "banco, permissões e relógio verificados"

passo "Preparando o armazenamento privado"
[ "$VINCULADO" = "1" ] || preparar_cofre
umask 022
. "$COD/instalacao/ativar.sh"
ok "app no ar em 127.0.0.1:3010"

# ---------------------------------------------------------------- 7. nginx e HTTPS
passo "Publicando no domínio"
sed "s/__DOMINIO__/$DOMINIO/g" "$COD/instalacao/nginx.conf.modelo" > /etc/nginx/sites-available/janete.conf
ln -sf /etc/nginx/sites-available/janete.conf /etc/nginx/sites-enabled/janete.conf
nginx -t >/dev/null 2>&1 || falha "configuração do nginx inválida (nginx -t)."
if pgrep -x nginx >/dev/null 2>&1; then
  nginx -s reload
else
  systemctl enable --now nginx >/dev/null 2>&1 || service nginx start >/dev/null 2>&1 || nginx
fi
# o nginx recarrega em segundo plano: espera o site novo responder
for i in $(seq 1 15); do
  curl -fs -o /dev/null -H "Host: $DOMINIO" http://127.0.0.1/entrar && break
  sleep 2
done
curl -fs -o /dev/null -H "Host: $DOMINIO" http://127.0.0.1/entrar || falha "o nginx não respondeu (confira com: nginx -t)."
ok "nginx publicando $DOMINIO"
if [ "$SEM_HTTPS" != "1" ]; then
  # a Let's Encrypt às vezes recusa o 1º pedido sem motivo: tenta até 3 vezes antes de desistir
  HTTPS_OK=0
  for i in 1 2 3; do
    if certbot --nginx -d "$DOMINIO" -m "$EMAIL" --agree-tos --non-interactive --redirect >/dev/null 2>&1; then
      HTTPS_OK=1; break
    fi
    sleep 20
  done
  [ "$HTTPS_OK" = "1" ] \
    || falha "o certificado HTTPS falhou. Confira se o domínio $DOMINIO aponta para o IP desta VPS e rode de novo (detalhes em /var/log/letsencrypt/letsencrypt.log)."
  ok "HTTPS ativo"
fi

# ---------------------------------------------------------------- 8. backup
passo "Backup diário"
systemctl enable --now cron >/dev/null 2>&1 || service cron start >/dev/null
cp "$COD/instalacao/backup.sh" "$BASE/backup.sh"; chmod 700 "$BASE/backup.sh"
mkdir -p "$BASE/backups"; chmod 700 "$BASE/backups"
cat > /etc/cron.d/janete-backup <<EOF
# Backup diário da Janete às 03:00 de Brasília (06:00 UTC)
0 6 * * * root $BASE/backup.sh >> /var/log/janete-backup.log 2>&1
EOF
ok "todo dia às 03:00, guardando 14 dias em $BASE/backups"

install -m 700 "$COD/instalacao/desinstalar.sh" "$BASE/desinstalar.sh"

# ---------------------------------------------------------------- 9. cadastro da dona
# Enquanto não houver dona ligada, o agendamento espera a 1ª conta, fecha o cadastro,
# liga a conta ao plano ChatGPT e se apaga.
SEM_DONA=0
if ! grep -Eq '^JANETE_CHATGPT_OWNER_ID=.+$' "$BASE/app.env"; then
  SEM_DONA=1
  cat > /etc/cron.d/janete-cadastro <<EOF
# Fecha o cadastro e liga a dona assim que a 1ª conta for criada (depois se apaga sozinho)
* * * * * root JANETE_NODE_IMG=$NODE_IMG sh $BASE/codigo/instalacao/fechar-cadastro.sh >> /var/log/janete-cadastro.log 2>&1
EOF
else
  rm -f /etc/cron.d/janete-cadastro
fi

passo "Pronto"
if [ "$SEM_DONA" = "1" ]; then
  INSTRUCAO="Abra o endereço agora e clique em Criar conta: a 1ª conta vira a dona do app.
  Um minuto depois o cadastro fecha sozinho e o plano ChatGPT fica liberado para ela."
else
  INSTRUCAO="Entre com a conta da dona. O cadastro público está fechado."
fi
cat <<EOF

  A AI PRO Janete está no ar: $URL
  Versão local: $REVISAO

  $INSTRUCAO
  Para usar o plano ChatGPT: Configuração > Cérebro > Continue with ChatGPT.
  Para atualizar, valide e execute o instalador do próximo pacote.

EOF
