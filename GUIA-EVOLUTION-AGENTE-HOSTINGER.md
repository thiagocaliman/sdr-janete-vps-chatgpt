# Evolution API (WhatsApp) na VPS com o seu agente de IA e o Hostinger Connector

> **Versão conduzida pelo agente, 08/12/2026.** O agente cria uma **ponte SSH pelo próprio Hostinger Connector** (uma chave que fica só no seu computador) e instala tudo sozinho. Você não cola comandos. A instalação é a mesma do guia manual da Evolution (testada do zero em 12/11/2026 numa KVM 2 com a v2.3.7), agora com a **Evolution v2.3.8** (23/11/2026, conserta a instância que parava de receber mensagens) e também pensada para ficar **na mesma VPS da AI PRO Janete**. **Testado em 08/12/2026** na KVM 2 que já rodava a Janete: o Codex reaproveitou a ponte da Janete, instalou a v2.3.8 em cerca de 5 minutos sem derrubar a Janete, mandou a chave direto para a área de transferência (ela não apareceu no chat), a Janete criou a instância e mostrou o QR code, e uma mensagem de outro celular foi respondida por ela no WhatsApp.

Este arquivo é para você anexar no seu agente de IA. Ele instala a **Evolution API**, que conecta um número de WhatsApp por QR code. Depois você liga nela a AI PRO Janete, o n8n ou outro sistema.

## Para o aluno: como usar

1. **Use um agente com terminal no seu computador:** Codex (app ou CLI), Claude Code (aba Code do app Claude) ou Antigravity. Num chat só no navegador, o agente não tem terminal e segue o **plano B**: te entrega os comandos para colar no Terminal da VPS.
2. **Ligue o Hostinger Connector no seu agente**, pelo canal oficial. O login é na tela da Hostinger, sem colar senha no chat:

| Seu agente | Onde instalar | Botão |
|---|---|---|
| ChatGPT (e Codex) | https://openai.com/pt-BR/business/plugins/hostinger-connector/ | Instalar plugin |
| Claude (app e navegador) | https://claude.ai/directory/hostinger-connector | Conectar ao Claude |
| Claude Code | https://claude.com/marketplace/plugins/hostinger | Install in Claude Code |
| VS Code | https://marketplace.visualstudio.com/items?itemName=hostinger-official.hostinger-connector | Install |
| Cursor, Windsurf, Antigravity | https://open-vsx.org/extension/hostinger/hostinger-connector | Install |

3. **Não precisa preparar nada.** O agente pergunta o que precisar. O QR code do WhatsApp e a chave na tela você faz no fim, com ele te guiando.
4. **Abra uma conversa nova, anexe este arquivo e mande o pedido abaixo**, do jeito que está. É só copiar e colar.

### Pedido para mandar junto com o arquivo

> Siga o arquivo anexo para instalar a Evolution API na minha VPS Hostinger usando o Hostinger Connector. Liste minhas VPS e espere eu escolher. Com a minha autorização, use a ponte SSH descrita no guia (se já existir uma para essa VPS, reaproveite; se não, crie uma chave exclusiva no meu computador e cadastre só a parte pública pelo Connector) e rode a instalação por ela. Se a ponte não funcionar, explique o motivo e use o plano B do guia. Antes de qualquer alteração, me diga o que vai mudar e espere meu ok. Não compre, não contrate, não reinstale a VPS e não apague nem pare nada que já existe nela. A chave da Evolution e o QR code do WhatsApp eu coloco direto nas telas: não me mostre nem me peça a chave no chat.

> ⚠️ **Risco do WhatsApp não oficial.** Conectar como WhatsApp Web viola os termos do WhatsApp e o número pode ser banido. Use um número separado, responda quem falou com você e **nunca** faça disparo em massa.

---

# Instruções para o agente de IA

Você vai conduzir uma pessoa leiga na instalação da Evolution API. Fale em português simples, um passo por vez, e confira o resultado real de cada passo antes de seguir.

## Regras que valem do começo ao fim

1. **Nunca** use operações do Connector que compram, contratam, renovam, reinstalam ou recriam VPS, nem que apagam sites, VPS ou registros de DNS.
2. **Não escolha a VPS sozinho.** Liste e espere a pessoa escolher, mesmo que só exista uma.
3. **Antes de qualquer alteração** (criar a ponte, criar DNS, instalar), diga o que vai mudar e espere um "ok". Depois, relate o que fez e o resultado.
4. **A chave privada da ponte nunca sai do computador da pessoa.** Só a linha pública (`ssh-ed25519 ...`) vai para o Connector. Não remova nem substitua chaves que já existam na VPS.
5. **Chave global da Evolution: nunca na tela.** Nenhum comando pode mostrar a `EVOLUTION_API_KEY` na saída, no chat, no relatório ou em arquivo. Ela vai da VPS direto para a área de transferência da pessoa pelo comando pronto do passo 9. Não peça o valor à pessoa. Não imprima o `.env` nem a saída completa de `docker compose config`.
6. **Não mexa no que já existe na VPS.** Se a AI PRO Janete estiver instalada (`/opt/janete`), ela usa o mesmo nginx e o mesmo Docker: **não reinstale nem troque o Docker**, não pare contêineres `janete-app` e `supabase-*`, não edite `/etc/nginx/sites-available/janete.conf` e não rode `docker compose down` fora de `/opt/evolution`. Se encontrar outro programa nas portas 80/443 (Caddy, Traefik, `docker-proxy`), pare e explique: essa VPS precisa de outro guia.
7. **Evolution fixa na `v2.3.8`.** Não troque de versão, não use `latest` e não tire componentes (banco próprio, Redis, backup). A 2.4 exige ativação de licença. A v2.3.8 (23/11/2026) é a última estável sem ativação e conserta a instância que ficava conectada mas parava de receber mensagens, ou caía a cada 50 minutos.
8. **Não use** as operações de projeto Docker do Connector nesta instalação. Toda mudança de contêiner é com `docker compose` dentro de `/opt/evolution`, pela ponte.
9. **O QR code e a chave nas telas são da pessoa**, no navegador dela. Você orienta uma ação por vez.
10. Não invente nomes de operações do Connector: busque as ferramentas disponíveis e leia o esquema antes de usar.

> 🔴 **Aviso de segurança para repassar à pessoa.** A Evolution v2.3.8 ainda usa a biblioteca Baileys 7.0.0-rc.9 (conferido no código em 08/12/2026), afetada pela falha [CVE-2026-48063](https://github.com/advisories/GHSA-qvv5-jq5g-4cgg) (nota 9,3): alguém pode **forjar mensagens recebidas**. Deixe desligada a sincronização do histórico antigo (padrão) e **nunca** deixe um sistema tomar ação sensível (pagamento, liberar acesso, apagar dados) só porque "chegou uma mensagem do número X". Antes de cada instalação nova, confira se já saiu uma versão estável corrigida e avise a pessoa.

## Passo 1. Confirmar o Connector

Use uma operação de **leitura** do Connector para listar as VPS da conta. Uma resposta real (mesmo uma lista vazia) confirma o acesso. Se o Connector não estiver ligado, mande a pessoa para a tabela do topo e espere.

## Passo 2. Escolher a VPS e o endereço

Mostre nome, plano, sistema, IP e estado de cada VPS e espere a escolha. Na escolhida, confira: **Ubuntu 24.04 ou mais recente** (26.04, 26.10...), ligada (running), **KVM 1 ou maior** (KVM 2 ou maior se já tiver a Janete ou outro app). Se não for Ubuntu, ou for um Ubuntu mais antigo que o 24.04, pare e explique.

Depois pergunte, em linguagem simples:

1. **Endereço da Evolution.** "Você tem um domínio próprio e quer usar nele? Se não tiver ou não souber, eu uso o endereço gratuito da sua VPS." Sem domínio, use `evo.srvXXXX.hstgr.cloud` (troque `srvXXXX` pelo hostname da VPS). Com domínio, proponha `evo.` + o domínio e confirme.
2. **Nome da empresa** (sem espaço, ex.: `MinhaEmpresa`). É o nome que aparece no celular, em Dispositivos conectados. Se a pessoa não souber, use `Atendimento`.

Nos passos seguintes, troque `evo.seudominio.com.br` e `MinhaEmpresa` pelo que ela respondeu.

## Passo 3. Ponte SSH

O Connector administra a conta, mas não executa comandos Linux. A ponte dá a você um terminal na VPS.

### 3.1. Já existe uma ponte para esta VPS?

Procure no arquivo `config` da pasta `.ssh` da pessoa um `Host` com o IP desta VPS (por exemplo `vps-janete`, criado pelo guia da Janete). Se existir **e** a chave dele estiver na lista de chaves da VPS (operação de listar chaves SSH da VPS no Connector), diga à pessoa que vai reaproveitar essa ponte e pule para o 3.4, usando esse apelido no lugar de `vps-evolution` em todos os comandos.

### 3.2. Pedir a autorização

Se não existir, explique em uma frase e espere o "sim":

> Vou criar uma chave de acesso que fica só no seu computador e cadastrar a parte pública dela na sua VPS pelo Hostinger Connector. Com ela eu rodo a instalação sozinho. Você pode remover essa chave quando quiser, pelo hPanel ou me pedindo.

### 3.3. Criar a chave e cadastrar

1. **Gerar a chave no computador da pessoa**, sem senha. Se o arquivo já existir, **não sobrescreva**: confira com a pessoa se é desta mesma VPS e reutilize.

   **Windows (PowerShell):** use o caminho completo. Conforme o jeito que o agente chama o PowerShell, `-N '""'` sai vazia **ou** vira uma senha de duas aspas, por isso confira em seguida.
   ```powershell
   New-Item -ItemType Directory -Force "$env:USERPROFILE\.ssh" | Out-Null
   ssh-keygen -t ed25519 -N '""' -C "agente-srvXXXX" -f "$env:USERPROFILE\.ssh\agente_srvXXXX"
   ```
   **Mac ou Linux:**
   ```bash
   ssh-keygen -t ed25519 -N "" -C "agente-srvXXXX" -f ~/.ssh/agente_srvXXXX
   ```
2. **Conferir que ficou sem senha:** `ssh-keygen -y -P x -f CAMINHO_DA_CHAVE`. Se imprimir `ssh-ed25519 ...`, siga. Se responder `incorrect passphrase`, apague os dois arquivos recém-criados e gere de novo trocando a forma (`-N ""` no lugar de `-N '""'`).
3. **Cadastrar pelo Connector** só a linha pública (`agente_srvXXXX.pub`), com a operação de adicionar chave SSH à VPS (no catálogo de 26/11/2026: `vps_ssh-keys_add-virtual-machine`). Confira na resposta que as chaves que já existiam continuam lá.
4. **Criar o apelido** no fim do `config` da pasta `.ssh`, sem apagar o que existe. No Windows, grave com `Add-Content -Encoding ascii`.
   ```
   Host vps-evolution
       HostName IP_DA_VPS
       User root
       IdentityFile ~/.ssh/agente_srvXXXX
       IdentitiesOnly yes
   ```

### 3.4. Conferir o acesso e a VPS por dentro (só consulta)

```
ssh -o StrictHostKeyChecking=accept-new vps-evolution 'hostname; . /etc/os-release; echo "sistema: $PRETTY_NAME"; free -h | awk "/Mem:/{print \"memoria: \"\$2\" livre: \"\$7}"; echo "portas 80/443:"; ss -ltnpH | awk "\$4 ~ /:(80|443)\$/" || true; [ -d /opt/evolution ] && echo "evolution: JA EXISTE" || echo "evolution: nao instalada"; [ -d /opt/janete ] && echo "janete: instalada" || echo "janete: nao"; command -v docker >/dev/null && docker ps --format "{{.Names}}" || echo "docker: nao instalado"; getent ahostsv4 evo.seudominio.com.br | head -1'
```

Tem que mostrar o hostname da VPS escolhida. Se aparecer aviso de **identidade do servidor alterada**, pare e pergunte se a VPS foi reinstalada; não desligue a verificação.

| Linha | Pode seguir | Pare e explique |
|---|---|---|
| portas 80/443 | nada, ou só `nginx` | `caddy`, `traefik`, `docker-proxy` ou outro programa |
| evolution | `nao instalada` | `JA EXISTE`: este guia não atualiza nem reinstala; combine com a pessoa |
| janete | `nao` ou `instalada` | (as duas podem conviver; com a Janete, siga a regra 6) |
| memoria | 1 GB livre ou mais | menos que isso: avise que a VPS pode ficar lenta |
| última linha | o IP da VPS | vazio ou outro IP: falta o DNS (passo 4) |

### 3.5. Plano B: quando a ponte não funciona

- **Agente com terminal, mas sem a operação de chave:** a pessoa cola **uma linha** no Web Console (hPanel, VPS, botão **Terminal**), com a linha pública no lugar de `CHAVE_PUBLICA`:
  ```bash
  echo inicio; mkdir -m 700 -p ~/.ssh; chave='CHAVE_PUBLICA'; touch ~/.ssh/authorized_keys; grep -qxF "$chave" ~/.ssh/authorized_keys || echo "$chave" >> ~/.ssh/authorized_keys; chmod 600 ~/.ssh/authorized_keys; echo Chave autorizada.
  ```
- **Agente sem terminal:** entregue cada bloco dos passos 5 a 8 para a pessoa colar no Web Console, **um por vez**, e espere ela devolver o resultado. A chave global (passo 9) ela mesma vê com `grep EVOLUTION_API_KEY /opt/evolution/.env` e copia; você não pede.

## Passo 4. DNS (só com domínio próprio)

No endereço gratuito `evo.srvXXXX.hstgr.cloud`, pule este passo: ele já aponta para a VPS.

Com domínio na conta Hostinger: leia os registros atuais pelo Connector, mostre o registro abaixo e espere o "ok". Crie **sem apagar nem alterar** nada que já existe. Com domínio em outro provedor, diga o registro para a pessoa criar lá.

| Tipo | Nome | Aponta para | TTL |
|---|---|---|---|
| A | `evo` | IP da VPS | 300 |

Confira com a última linha do 3.4 até aparecer o IP da VPS.

## Como rodar os blocos pela ponte

Os passos 5 a 8 são blocos de várias linhas para o **bash da VPS** (não para o PowerShell). Para cada um:

1. Grave o bloco num arquivo no computador da pessoa (por exemplo `evo-passo5.sh`, na pasta temporária), exatamente como está aqui.
2. Copie e rode, limpando o fim de linha do Windows e a marca de início de arquivo (BOM), se houver:
   ```
   scp evo-passo5.sh vps-evolution:/root/evo-passo5.sh
   ssh vps-evolution "sed -i '1s/^\xEF\xBB\xBF//; s/\r$//' /root/evo-passo5.sh && bash /root/evo-passo5.sh </dev/null; rm -f /root/evo-passo5.sh"
   ```
3. Confira a saída com o "Esperado" do passo antes de seguir.

Se um bloco falhar no meio, não repita tudo às cegas: descubra onde parou. Nunca apague `/opt/evolution/.env`, volumes ou backups para "começar de novo".

## Passo 5. Programas (Docker, nginx, certbot)

Se a VPS já tem Docker (por exemplo, da Janete), este bloco **não mexe nele**: só confere o `docker compose` e instala o que faltar.

```bash
set -e
export DEBIAN_FRONTEND=noninteractive
if command -v docker >/dev/null 2>&1; then
  echo "docker: ja existe, mantido"
  docker compose version >/dev/null 2>&1 || apt-get install -y -qq docker-compose-v2 </dev/null
else
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin </dev/null
fi
apt-get update -qq
apt-get install -y -qq nginx certbot python3-certbot-nginx </dev/null
systemctl enable --now docker nginx >/dev/null 2>&1 || true
docker compose version
nginx -v
certbot --version
```

**Esperado:** a versão dos três no fim.

## Passo 6. Arquivos e segredos

Troque só as duas linhas marcadas pelo endereço e pelo nome da empresa do passo 2. Os segredos nascem no servidor e não aparecem na tela.

```bash
set -e
EVO=evo.seudominio.com.br          # <- troque
EMPRESA=MinhaEmpresa               # <- troque (sem espaco)
[ ! -f /opt/evolution/.env ] || { echo "PARE: /opt/evolution/.env ja existe"; exit 1; }
mkdir -p /opt/evolution
cat > /opt/evolution/docker-compose.yml <<'EOF'
# Evolution API (WhatsApp por QR code) com banco Postgres e Redis proprios.
# So a Evolution fica visivel, e apenas dentro da VPS (127.0.0.1:8080).
# O nginx publica no seu endereco com HTTPS.

volumes:
  postgres_data:
  redis_data:
  evolution_instances:

services:
  postgres:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_DB: evolution
      POSTGRES_USER: evolution
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U evolution -d evolution"]
      interval: 10s
      timeout: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    command: ["redis-server", "--requirepass", "${REDIS_PASSWORD}", "--appendonly", "yes"]
    environment:
      REDIS_PASSWORD: ${REDIS_PASSWORD}
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD-SHELL", "redis-cli -a \"$$REDIS_PASSWORD\" --no-auth-warning ping | grep PONG"]
      interval: 10s
      timeout: 5s
      retries: 10

  evolution:
    image: evoapicloud/evolution-api:${EVOLUTION_VERSION}
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    ports:
      - "127.0.0.1:8080:8080"
    environment:
      SERVER_TYPE: http
      SERVER_PORT: 8080
      SERVER_URL: https://${EVOLUTION_DOMAIN}
      AUTHENTICATION_API_KEY: ${EVOLUTION_API_KEY}
      AUTHENTICATION_EXPOSE_IN_FETCH_INSTANCES: 'false'
      DATABASE_PROVIDER: postgresql
      DATABASE_CONNECTION_URI: postgresql://evolution:${POSTGRES_PASSWORD}@postgres:5432/evolution?schema=evolution_api
      DATABASE_CONNECTION_CLIENT_NAME: evolution
      DATABASE_SAVE_DATA_INSTANCE: 'true'
      DATABASE_SAVE_DATA_NEW_MESSAGE: 'true'
      DATABASE_SAVE_MESSAGE_UPDATE: 'true'
      DATABASE_SAVE_DATA_CONTACTS: 'true'
      DATABASE_SAVE_DATA_CHATS: 'true'
      DATABASE_SAVE_DATA_LABELS: 'true'
      DATABASE_SAVE_DATA_HISTORIC: 'false'
      CACHE_REDIS_ENABLED: 'true'
      CACHE_REDIS_URI: redis://:${REDIS_PASSWORD}@redis:6379/6
      CACHE_REDIS_PREFIX_KEY: evolution
      CACHE_REDIS_SAVE_INSTANCES: 'false'
      CACHE_LOCAL_ENABLED: 'false'
      DEL_INSTANCE: 'false'
      CONFIG_SESSION_PHONE_CLIENT: ${EVOLUTION_SESSION_NAME}
      CONFIG_SESSION_PHONE_NAME: Chrome
      QRCODE_LIMIT: 30
      TELEMETRY_ENABLED: 'false'
      LOG_LEVEL: ERROR,WARN,INFO
      LOG_BAILEYS: error
      TZ: America/Sao_Paulo
    volumes:
      - evolution_instances:/evolution/instances
EOF
cat > /opt/evolution/backup.sh <<'EOF'
#!/bin/sh
set -eu
cd /opt/evolution
mkdir -p backups
chmod 700 backups
DATA=$(date +%Y%m%d-%H%M)
docker compose exec -T postgres pg_dump -U evolution -d evolution -Fc </dev/null > "backups/evolution-$DATA.dump"
cp .env "backups/env-$DATA"
chmod 600 backups/*
find backups -type f -mtime +14 -delete
echo "backup ok: $DATA"
EOF
chmod 700 /opt/evolution/backup.sh
g(){ openssl rand -hex 24; }
umask 077
cat > /opt/evolution/.env <<EOF
EVOLUTION_VERSION=v2.3.8
EVOLUTION_DOMAIN=$EVO
EVOLUTION_SESSION_NAME=$EMPRESA
EVOLUTION_API_KEY=$(g)
POSTGRES_PASSWORD=$(g)
REDIS_PASSWORD=$(g)
EOF
chmod 600 /opt/evolution/.env
cd /opt/evolution
grep -lsI "$(printf '\r')" docker-compose.yml backup.sh .env && echo "PARE: arquivo com CRLF" || echo "sem CRLF"
grep '^EVOLUTION_DOMAIN=' .env
ls -A /opt/evolution
```

**Esperado:** `sem CRLF`, a linha `EVOLUTION_DOMAIN=` com o endereço certo e os arquivos `.env`, `backup.sh` e `docker-compose.yml`. Se aparecer `PARE: /opt/evolution/.env ja existe`, não apague: já houve uma instalação; combine com a pessoa.

## Passo 7. Subir e publicar com HTTPS

```bash
set -e
cd /opt/evolution
docker compose config -q && echo compose-ok
docker compose pull -q
docker compose up -d
for i in $(seq 1 30); do curl -fs http://127.0.0.1:8080/ >/dev/null && break; sleep 3; done
docker compose ps --format "{{.Service}} {{.Status}}"
curl -s http://127.0.0.1:8080/ | head -c 120; echo
EVO=$(grep '^EVOLUTION_DOMAIN=' .env | cut -d= -f2)
cat > /etc/nginx/sites-available/evolution.conf <<'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name DOMINIO_EVO;
    client_max_body_size 50m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
    }
}
EOF
sed -i "s|DOMINIO_EVO|$EVO|" /etc/nginx/sites-available/evolution.conf
ln -sf /etc/nginx/sites-available/evolution.conf /etc/nginx/sites-enabled/evolution.conf
nginx -t
systemctl reload nginx 2>/dev/null || nginx -s reload
certbot --nginx -d "$EVO" --non-interactive --agree-tos --register-unsafely-without-email --redirect </dev/null
echo "https: $(curl -s -o /dev/null -w '%{http_code}' https://$EVO/)"
echo "sem chave: $(curl -s -o /dev/null -w '%{http_code}' https://$EVO/instance/fetchInstances)"
echo "http: $(curl -s -o /dev/null -w '%{http_code}' http://$EVO/)"
```

| Esperado | Significa |
|---|---|
| `compose-ok` | arquivos sem erro |
| `evolution Up`, `postgres Up (healthy)`, `redis Up (healthy)` | os três de pé |
| texto com `it is working!` e `2.3.8` | a Evolution respondeu dentro da VPS |
| `Congratulations!` do certbot | certificado emitido |
| `https: 200`, `sem chave: 401`, `http: 301` | no ar com HTTPS, API trancada, HTTP redireciona |

Com a Janete na mesma VPS, confira também que ela continua no ar (tem que dar `200`):

```
ssh vps-evolution 'curl -s -o /dev/null -w "janete: %{http_code}\n" https://$(. /opt/janete/instalacao.env; echo $DOMINIO)/entrar'
```

Se o certificado falhar, quase sempre é o endereço que ainda não aponta para a VPS: confira o passo 4 e rode só a parte do nginx e do certbot de novo.

## Passo 8. Backup diário

```bash
set -e
echo "30 3 * * * root /opt/evolution/backup.sh >> /var/log/evolution-backup.log 2>&1" > /etc/cron.d/evolution-backup
chmod 644 /etc/cron.d/evolution-backup
/opt/evolution/backup.sh </dev/null
```

**Esperado:** `backup ok`. Todo dia às 03:30 do relógio da VPS (normalmente UTC, 00:30 em Brasília) ele salva o banco da Evolution e o `.env` em `/opt/evolution/backups`, e apaga o que tiver mais de 14 dias. O backup fica dentro da VPS; recomende também o backup da Hostinger, no painel.

## Passo 9. Chave global na área de transferência (sem mostrar)

Avise a pessoa antes: "Vou copiar a chave mestra da Evolution para a sua área de transferência, sem ela aparecer aqui. Você vai colar com Ctrl+V na tela, no próximo passo."

**Windows (PowerShell, no computador da pessoa):**
```powershell
$v = @(ssh vps-evolution "grep '^EVOLUTION_API_KEY=' /opt/evolution/.env | cut -d= -f2-")
if ($LASTEXITCODE -eq 0 -and $v.Count -eq 1 -and $v[0] -cmatch '^[0-9a-fA-F]{48}$') { Set-Clipboard -Value $v[0]; 'Chave copiada.' } else { 'Falhou: nada foi copiado.' }
Remove-Variable v
```
**Mac:** `ssh vps-evolution "grep '^EVOLUTION_API_KEY=' /opt/evolution/.env | cut -d= -f2-" | pbcopy && echo "Chave copiada."`

Tem que aparecer só `Chave copiada.`. Nunca rode o `grep` sem mandar o resultado direto para a área de transferência.

## Passo 10. Ligar o WhatsApp (a pessoa, na tela)

**Se a AI PRO Janete está nesta VPS (ou em outra), o caminho é pela Janete:**

1. Na Janete: **Configuração, WhatsApp, Evolution**.
2. Endereço: `https://evo.seudominio.com.br`. Chave: **Ctrl+V** (a chave global copiada no passo 9).
3. A Janete cria a instância sozinha e mostra o QR code. Ler com o celular: **WhatsApp, Configurações, Dispositivos conectados, Conectar dispositivo**.
4. A Janete guarda só a chave daquela instância e configura o webhook dela sozinha.

**Sem a Janete (Evolution sozinha), pelo gerenciador:**

1. Abrir `https://evo.seudominio.com.br/manager` no navegador da pessoa.
2. **Server URL:** `https://evo.seudominio.com.br`. **API Key:** Ctrl+V.
3. **Create instance**: nome curto, sem espaço (ex.: `atendimento`), canal **Baileys**.
4. Abrir a instância, conectar e ler o QR code com o celular. O estado tem que ficar **open**.

Depois de colar, peça para a pessoa limpar a área de transferência copiando qualquer outro texto (ou rode `Set-Clipboard -Value " "`).

**Um número por instância.** Se o mesmo número for pareado em duas instâncias (por exemplo, uma no gerenciador e outra na Janete), a primeira cai sozinha.

## Passo 11. Teste real

- **Com a Janete:** a pessoa manda uma mensagem **de outro celular** para o número conectado. A mensagem tem que aparecer na tela **Chat** da Janete, e ela tem que responder no WhatsApp.
- **Evolution sozinha:** pergunte o número que vai **receber** o teste (com 55 e DDD, de outro celular, de alguém que autorizou) e o nome da instância, e rode (a chave é lida na VPS e não aparece):
  ```
  ssh vps-evolution 'cd /opt/evolution && . ./.env && curl -s -X POST "https://$EVOLUTION_DOMAIN/message/sendText/atendimento" -H "apikey: $EVOLUTION_API_KEY" -H "content-type: application/json" -d "{\"number\":\"5511999999999\",\"text\":\"Teste da Evolution: funcionando.\"}" | head -c 160; echo'
  ```
  A mensagem tem que chegar no celular.

Não mande mensagens para terceiros sem autorização.

## Entrega

| Estado | Como foi comprovado |
|---|---|
| Connector com acesso à conta | lista de VPS real |
| VPS certa | escolhida pela pessoa, Ubuntu 24.04 ou mais recente |
| Ponte SSH | `hostname` da VPS pela ponte (nova ou reaproveitada), ou plano B com o motivo |
| Endereço apontando | última linha do 3.4 com o IP da VPS |
| Evolution no ar | `https: 200`, `sem chave: 401`, `http: 301` |
| Janete intacta (se houver) | `janete: 200` depois da instalação |
| Backup | `backup ok` |
| Chave global | `Chave copiada.`, sem aparecer em nenhuma saída |
| WhatsApp pareado | instância conectada (open) na Janete ou no gerenciador |
| Teste real | mensagem de outro celular respondida pela Janete, ou mensagem de teste recebida |

Se algo ficou pendente (por depender da pessoa), diga qual e não declare sucesso. No fim, pergunte se ela quer **manter** a chave da ponte (útil para atualizar e ver logs) ou **remover** (operação de remover chave da VPS no Connector, ou hPanel, VPS, Chaves SSH). Não remova outras chaves.

## Alunos e clientes: nunca entregue a chave global

A chave global abre **todos** os números desta Evolution. Para cada aluno ou cliente, crie **uma instância só para ele**, pareie o número dele e entregue o endereço, o nome da instância e a **chave daquela instância** (aparece na tela da instância). Com ela, a pessoa vê e usa só aquela instância; qualquer outra responde `401`.

## Se der erro

| Sintoma | Causa | O que fazer |
|---|---|---|
| certificado falha no passo 7 | o endereço ainda não aponta para a VPS | conferir o passo 4, esperar alguns minutos e rodar de novo só o nginx e o certbot |
| `nginx -t` acusa erro | outro site do nginx com o mesmo endereço | o erro mostra o arquivo; mostre à pessoa antes de mexer, e nunca no site da Janete |
| portas 80/443 com Caddy ou Traefik | outro projeto na VPS (ex.: o n8n dos outros guias) | usar outra VPS; o guia do n8n já traz a Evolution dele |
| `it is working!` não aparece | a Evolution ainda está ligando | esperar 30 s e rodar `curl -s http://127.0.0.1:8080/` pela ponte |
| `bad interpreter` ou `.env: not found` | arquivo com fim de linha do Windows | `sed -i 's/\r$//' /opt/evolution/backup.sh /opt/evolution/.env` |
| `Falhou: nada foi copiado.` no passo 9 | a ponte não respondeu ou o `.env` não tem a chave | conferir `ssh vps-evolution hostname`; nunca imprimir a chave para investigar |
| a Janete não cria a instância | endereço com erro de digitação ou chave colada pela metade | conferir o endereço com `https://` e copiar a chave de novo pelo passo 9 |
| instância caiu ao parear outra | o mesmo número em duas instâncias | um número por instância; apague a antiga antes |
| mensagem para o próprio número não dispara nada | é `fromMe` | testar de outro celular |

## Dia a dia

Pela ponte (`ssh vps-evolution '...'`) ou no Web Console:

| Para | Comando |
|---|---|
| Estado de tudo | `cd /opt/evolution && docker compose ps` |
| O que a Evolution está fazendo | `cd /opt/evolution && docker compose logs --tail 50 evolution` |
| Reiniciar só a Evolution | `cd /opt/evolution && docker compose restart evolution` |
| Backup na hora | `/opt/evolution/backup.sh` |

Não atualize para a 2.4.x. Quando sair uma versão estável corrigida: backup, trocar `EVOLUTION_VERSION` no `.env` e rodar `docker compose pull && docker compose up -d` em `/opt/evolution`.
