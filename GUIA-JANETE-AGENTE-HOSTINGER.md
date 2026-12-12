# AI PRO Janete na VPS com o seu agente de IA e o Hostinger Connector

> **Versão com o plano ChatGPT.** A Janete pode responder usando a assinatura ChatGPT da dona, em vez de uma chave de API paga. Instalação testada do zero numa VPS KVM 2 em 07/12/2026: pacote, Zernio, login do ChatGPT pelo painel e atendimento real pelo WhatsApp.
>
> **Desde 08/12/2026, o aluno não cola comandos.** O agente cria uma **ponte SSH pelo próprio Hostinger Connector** (uma chave que fica só no computador do aluno) e roda a instalação sozinho. A conta dona é criada na tela do app: a 1ª conta vira a dona, e o cadastro fecha sozinho um minuto depois.

Este arquivo é para você anexar no seu agente de IA. Ele conduz a instalação da **AI PRO Janete** (SDR de WhatsApp com inteligência artificial) na sua VPS Hostinger.

## Para o aluno: como usar

1. **Use um agente com terminal no seu computador:** Codex (app ou CLI), Claude Code (aba Code do app Claude) ou Antigravity. Num chat só no navegador (ChatGPT ou Claude na web), o agente não tem terminal: ele segue o **plano B** e te entrega os comandos para colar no Terminal da VPS.
2. **Ligue o Hostinger Connector no seu agente**, pelo canal oficial. Em todos o login é na tela da Hostinger, sem colar senha no chat:

| Seu agente | Onde instalar | Botão |
|---|---|---|
| ChatGPT (e Codex) | https://openai.com/pt-BR/business/plugins/hostinger-connector/ | Instalar plugin |
| Claude (app e navegador) | https://claude.ai/directory/hostinger-connector | Conectar ao Claude |
| Claude Code | https://claude.com/marketplace/plugins/hostinger | Install in Claude Code |
| VS Code | https://marketplace.visualstudio.com/items?itemName=hostinger-official.hostinger-connector | Install |
| Cursor, Windsurf, Antigravity | https://open-vsx.org/extension/hostinger/hostinger-connector | Install |

3. **Não precisa preparar nada.** O agente pergunta o que precisar (por exemplo, se você tem domínio e qual e-mail usar). A senha da Janete, a conta ChatGPT ou a chave da IA, o WhatsApp e a voz você só usa no fim, direto nas telas do app.
4. **Abra uma conversa nova, anexe este arquivo e mande o pedido abaixo**, do jeito que está. É só copiar e colar.

### Pedido para mandar junto com o arquivo

> Siga o arquivo anexo para instalar a AI PRO Janete na minha VPS Hostinger usando o Hostinger Connector. Liste minhas VPS e espere eu escolher. Com a minha autorização, crie a ponte SSH descrita no guia (chave exclusiva no meu computador, só a parte pública cadastrada pelo Connector) e rode a instalação por ela. Se a ponte não funcionar, explique o motivo e use o plano B do guia. Antes de qualquer alteração, me diga o que vai mudar e espere meu ok. Não compre, não contrate, não reinstale a VPS e não apague nada que já existe nela. Senhas, chaves de IA, o login do ChatGPT e o QR code do WhatsApp eu coloco direto nas telas: não me peça no chat.

O agente faz a parte técnica: VPS, DNS e instalação. Você autoriza o login da Hostinger, escolhe a VPS, aprova a ponte e faz as telas do app com ele te guiando.

---

# Instruções para o agente de IA

Você vai conduzir uma pessoa leiga na instalação da AI PRO Janete. Fale em português simples, um passo por vez, e confira o resultado real de cada passo antes de seguir.

Repositório desta versão: https://github.com/thiagocaliman/sdr-janete-vps-chatgpt. A instalação usa o pacote publicado em **Releases** desse repositório, nunca o código da pasta direto.

## Regras que valem do começo ao fim

- **Nunca** use operações do Connector que compram, contratam, renovam, reinstalam ou recriam VPS, nem que apagam sites, VPS ou registros de DNS. Recriar a VPS apaga tudo que está nela, sem volta.
- **Não escolha a VPS sozinho.** Liste e espere a pessoa escolher, mesmo que só exista uma.
- **Antes de qualquer alteração** (criar a ponte, criar um registro de DNS, instalar), diga exatamente o que vai mudar e espere um "ok".
- **Não peça e não aceite no chat** senha, chave de IA, token ou QR code. Se a pessoa colar um segredo, avise para trocar depois e não repita o valor.
- **A chave privada da ponte nunca sai do computador da pessoa.** Não mostre, não copie e não envie. Só a linha pública (`ssh-ed25519 ...`) vai para o Connector. Não remova nem substitua chaves que já existam na VPS.
- **Não mostre** o conteúdo de `/opt/janete/app.env`, `/opt/janete/build.env`, `/opt/janete/instalacao.env` nem `/opt/janete/supabase/.env`. Não faça `select *` nas tabelas `motor`, `conexoes` e `ia_chaves`.
- **Não abra** as portas do Supabase para a internet e **não edite** arquivos em `/opt/janete/codigo`.
- **Não leia, não copie e não apague** a pasta `/opt/janete/chatgpt`: ela guarda o login do ChatGPT cifrado e a chave que abre esse cofre.
- **Não crie a conta dona** nem nenhuma conta no app. Quem cria é a pessoa, na tela, logo depois da instalação.
- **Não rode** `/opt/janete/desinstalar.sh` sem a pessoa pedir com todas as letras: ele apaga o app e as conversas.
- **Não use** as operações de projeto Docker do Connector nesta instalação: a Janete não é um projeto do Docker Manager.
- Não invente nomes de operações do Connector: busque as ferramentas disponíveis e leia o esquema antes de usar.

## Passo 1. Confirmar o Connector

Use uma operação de **leitura** do Connector para listar as VPS da conta. Uma resposta real (mesmo uma lista vazia) confirma o acesso. Só encontrar a ferramenta no catálogo não confirma login.

Se o Connector não estiver ligado, mande a pessoa para a tabela "Ligue o Hostinger Connector" do topo e espere.

## Passo 2. Escolher e conferir a VPS

Mostre nome, plano, sistema, IP e estado de cada VPS e espere a escolha. Na escolhida, confira pelo Connector:

| Item | Precisa ser |
|---|---|
| Sistema | Ubuntu 24.04 ou mais recente (26.04, 26.10...) |
| Plano | KVM 2 ou maior (2 CPUs e 8 GB) |
| Estado | ligada (running) |

Se não for Ubuntu, ou for um Ubuntu mais antigo que o 24.04 (22.04, por exemplo), pare e explique: no hPanel, a pessoa troca o sistema da VPS para o Ubuntu mais recente e manda o guia de novo. Reinstalar o sistema não faz parte deste pedido. Ubuntu 26.04 ou mais novo pode seguir normalmente: o instalador aceita.

Com a VPS escolhida, pergunte as duas coisas que a instalação precisa, uma de cada vez e em linguagem simples:

1. **Endereço do app.** "Você tem um domínio próprio (por exemplo, `suaempresa.com.br`) e quer usar nele? Se não tiver ou não souber, eu uso o endereço gratuito da sua VPS." Sem domínio, ou se a pessoa não souber responder, use `janete.srvXXXX.hstgr.cloud` (troque `srvXXXX` pelo hostname da VPS escolhida). Com domínio, proponha `janete.` + o domínio dela e confirme.
2. **E-mail.** "Qual e-mail eu uso para o certificado de segurança do site (HTTPS)? Pode ser o seu e-mail de sempre." Ele só vai para a Let's Encrypt; não é login.

Nos passos seguintes, onde aparecer `janete.seudominio.com.br` e `voce@email.com`, use o que ela respondeu.

## Passo 3. Ponte SSH pelo Connector

O Connector administra a conta e a VPS, mas não executa comandos Linux. A ponte dá a você um terminal na VPS, com uma chave que só existe no computador da pessoa.

### 3.1. Pedir a autorização

Explique em uma frase e espere o "sim":

> Vou criar uma chave de acesso que fica só no seu computador e cadastrar a parte pública dela na sua VPS pelo Hostinger Connector. Com ela eu rodo a instalação sozinho. Você pode remover essa chave quando quiser, pelo hPanel ou me pedindo.

### 3.2. Criar a chave e cadastrar

Nos exemplos, troque `srvXXXX` pelo hostname da VPS escolhida.

1. **Gerar a chave no computador da pessoa**, sem senha. Se o arquivo já existir, **não sobrescreva**: confira com a pessoa se é a chave desta mesma VPS e reutilize.

   **Windows (PowerShell; o Windows 10/11 já traz o OpenSSH).** O PowerShell não entende `~` nesse comando: use o caminho completo. Conforme o jeito que o agente chama o PowerShell, `-N '""'` sai vazia **ou** vira uma senha de duas aspas. Por isso gere e **confira** em seguida.
   ```powershell
   New-Item -ItemType Directory -Force "$env:USERPROFILE\.ssh" | Out-Null
   ssh-keygen -t ed25519 -N '""' -C "agente-srvXXXX" -f "$env:USERPROFILE\.ssh\agente_srvXXXX"
   ```
   **Mac ou Linux:**
   ```bash
   ssh-keygen -t ed25519 -N "" -C "agente-srvXXXX" -f ~/.ssh/agente_srvXXXX
   ```
   No bash, nunca use `-N '""'`: lá ele sempre cria a senha de duas aspas.
2. **Conferir que a chave ficou sem senha:**
   ```
   ssh-keygen -y -P x -f CAMINHO_DA_CHAVE
   ```
   - Imprimiu uma linha `ssh-ed25519 ...`: está **sem senha**. Siga.
   - Respondeu `incorrect passphrase`: ficou **com senha**. Apague os dois arquivos que acabaram de ser criados (`agente_srvXXXX` e `agente_srvXXXX.pub`), gere de novo trocando a forma (`-N ""` no lugar de `-N '""'`) e confira outra vez.
   - Se `-N ""` responder `Too many arguments`, o terminal é o PowerShell 5.1: nele a forma certa é `-N '""'`.
3. **Ler só a parte pública** (`agente_srvXXXX.pub`, uma linha que começa com `ssh-ed25519`).
4. **Cadastrar pelo Connector** com a operação de adicionar chave SSH à VPS (no catálogo de 26/11/2026: `vps_ssh-keys_add-virtual-machine`, com o ID da VPS e a linha pública). Ela adiciona ao `root`, entra sem reiniciar e devolve a lista completa de chaves: confira se as que já existiam continuam lá.
5. **Criar um apelido** no arquivo `config` da pasta `.ssh` da pessoa. Acrescente no fim e não apague o que já existe. No Windows, grave com `Add-Content -Encoding ascii` (o `Out-File` do PowerShell 5.1 grava com BOM e o SSH pode recusar o arquivo).
   ```
   Host vps-janete
       HostName IP_DA_VPS
       User root
       IdentityFile ~/.ssh/agente_srvXXXX
       IdentitiesOnly yes
   ```

### 3.3. Conferir o acesso e a VPS por dentro (só consulta)

```
ssh -o StrictHostKeyChecking=accept-new vps-janete '. /etc/os-release; echo "sistema: $PRETTY_NAME"; hostname; free -h | awk "/Mem:/{print \"memoria: \"\$2}"; echo "portas 80/443:"; ss -ltnpH | awk "\$4 ~ /:(80|443)\$/" || true; [ -d /opt/janete ] && echo "janete: JA EXISTE" || echo "janete: nao instalada"; command -v docker >/dev/null && docker ps --format "{{.Names}}" || echo "docker: nao instalado"'
```

Tem que mostrar o hostname da VPS escolhida. O `accept-new` grava a identidade do servidor **só no primeiro acesso**. Se depois aparecer aviso de identidade alterada, pare e confirme a causa com a pessoa; não apague a identidade conhecida nem desligue a verificação.

| Linha | Pode seguir | Pare e explique |
|---|---|---|
| portas 80/443 | nada listado, ou só `nginx` | `caddy`, `traefik`, `docker-proxy` ou outro programa: outro projeto ocupa as portas (por exemplo o n8n dos outros guias). A Janete precisa de uma VPS separada ou das portas liberadas. Não derrube o outro projeto |
| janete | `nao instalada` | `JA EXISTE`: é atualização. Rodar o instalador de novo mantém dados e chaves e troca só o app. Confirme com a pessoa se é isso que ela quer |
| docker | não instalado, ou só contêineres `janete-app` e `supabase-*` | outros contêineres: mostre a lista e confirme que a pessoa sabe o que é antes de seguir |

### 3.4. Plano B: quando a ponte não funciona

Casos: o agente não tem terminal; o Connector não tem a operação de chave; o cadastro deu erro; o SSH não entra depois de um minuto.

- **Agente com terminal, mas sem a operação de chave:** a pessoa cola **uma linha** no Web Console (hPanel, VPS, botão **Terminal**), com a linha pública no lugar de `CHAVE_PUBLICA`:
  ```bash
  echo inicio; mkdir -m 700 -p ~/.ssh; chave='CHAVE_PUBLICA'; touch ~/.ssh/authorized_keys; grep -qxF "$chave" ~/.ssh/authorized_keys || echo "$chave" >> ~/.ssh/authorized_keys; chmod 600 ~/.ssh/authorized_keys; echo Chave autorizada.
  ```
  Tem que aparecer `Chave autorizada.`. Depois siga o 3.3.
- **Agente sem terminal:** entregue cada bloco dos passos seguintes para a pessoa colar no Web Console, **um por vez**, sem o `ssh vps-janete '...'` em volta. Diga o resultado esperado e espere ela devolver o que apareceu. No passo 6, use o comando do plano B (a aba do Terminal precisa ficar aberta até o fim).

## Passo 4. Apontar o subdomínio

O subdomínio precisa apontar para o IP da VPS **antes** da instalação, senão o certificado HTTPS falha.

**Se o domínio está na conta Hostinger:** leia os registros atuais pelo Connector. Mostre o registro que vai criar e espere o "ok":

| Tipo | Nome | Aponta para | TTL |
|---|---|---|---|
| A | `janete` (a parte antes do domínio) | IP da VPS escolhida | 300 |

Crie **sem apagar nem alterar** nenhum registro que já existe (site, e-mail, verificações). Se já existir um registro com o mesmo nome apontando para outro lugar, pare e pergunte.

**Se o domínio está em outro provedor:** diga exatamente o registro acima para a pessoa criar lá.

**Sem domínio próprio:** toda VPS Hostinger tem um endereço `srvXXXX.hstgr.cloud` (aparece no hostname da VPS), e qualquer subdomínio dele já aponta para ela. Dá para usar `janete.srvXXXX.hstgr.cloud` sem criar registro.

Confira (tem que aparecer o IP da VPS; troque pelo subdomínio real):

```
ssh vps-janete 'getent ahostsv4 janete.seudominio.com.br | head -1'
```

Se não aparecer nada, espere 2 minutos e confira de novo.

## Passo 5. Baixar o pacote

A instalação usa três arquivos publicados juntos: o instalador, o pacote do app e as somas que provam que nada foi alterado no caminho.

```
ssh vps-janete 'mkdir -p /root/pacote-janete && cd /root/pacote-janete && rm -f instalar.sh janete.tar.gz SHA256SUMS && for f in instalar.sh janete.tar.gz SHA256SUMS; do curl -fsSLO https://github.com/thiagocaliman/sdr-janete-vps-chatgpt/releases/latest/download/$f || echo "FALHOU: $f"; done; sha256sum -c SHA256SUMS'
```

Esperado: `janete.tar.gz: OK` e `instalar.sh: OK`. Se aparecer `FALHOU` ou `FAILED`, não siga: rode de novo.

## Passo 6. Instalar

Antes, avise a pessoa:
- leva de **15 a 30 minutos** na primeira vez, quase tudo download;
- **assim que terminar, ela precisa abrir o endereço e criar a conta dela na hora** (passo 7). Enquanto ninguém cria conta, o cadastro fica aberto, e a **1ª conta criada vira a dona do app**. Peça para ela ficar por perto.

Rode em segundo plano, com o subdomínio e o e-mail da pessoa, para a instalação não cair se a sua conexão fechar. O comando responde `iniciado` na hora e devolve o terminal:

```
ssh vps-janete 'cd /root/pacote-janete || exit 1; JANETE_DOMINIO=janete.seudominio.com.br JANETE_EMAIL=voce@email.com setsid nohup bash instalar.sh > /root/janete-instalacao.log 2>&1 < /dev/null & echo iniciado'
```

Acompanhe a cada 2 ou 3 minutos, até aparecer o fim. Copie o comando como está: os colchetes em `[b]ash` fazem a conferência não contar a si mesma.

```
ssh vps-janete 'tail -5 /root/janete-instalacao.log; pgrep -f "[b]ash instalar.sh" >/dev/null && echo "AINDA RODANDO" || echo "TERMINOU"'
```

O instalador faz, nesta ordem: confere o pacote, o sistema e as portas, instala Docker, nginx e certbot, sobe o Supabase (banco, login e arquivos), compila o app, cria a estrutura do banco, prepara o cofre do ChatGPT, publica no nginx com HTTPS, agenda o backup diário (03:00 de Brasília, guarda 14 dias) e deixa agendado o fechamento do cadastro.

**Sucesso:** `TERMINOU` e, no log, `A AI PRO Janete está no ar:` com o endereço. Confira também:

```
ssh vps-janete 'docker ps --format "{{.Names}} {{.Status}}" | grep -E "janete|supabase"; curl -s -o /dev/null -w "site: %{http_code}\n" https://janete.seudominio.com.br/entrar'
```

Esperado: `janete-app` e os `supabase-*` como `Up`, e `site: 200`.

Se der erro, aparece `Erro:` no log: leia a mensagem e use a tabela "Se der erro" no fim deste arquivo. **Rodar o mesmo comando de novo é sempre seguro**: ele continua de onde parou e não apaga dados. Não proponha reinstalar a VPS.

**Plano B (sem ponte):** a pessoa cola no Web Console e deixa a aba aberta até o fim:

```bash
cd /root/pacote-janete && JANETE_DOMINIO=janete.seudominio.com.br JANETE_EMAIL=voce@email.com bash instalar.sh
```

## Passo 7. A conta dona (logo depois da instalação)

1. A pessoa abre o endereço no navegador dela, clica em **Criar conta** e cadastra nome, e-mail e senha. **Ela digita a senha na tela; não peça no chat.**
2. Um minuto depois, o cadastro fecha sozinho e a conta dela fica ligada ao plano ChatGPT. Confira:

   ```
   ssh vps-janete 'test -f /etc/cron.d/janete-cadastro && echo AGUARDANDO || echo FECHADO; tail -3 /var/log/janete-cadastro.log 2>/dev/null'
   ```

   Esperado: `FECHADO`, com as linhas `cadastro fechado` e `dona ligada ao plano ChatGPT e app religado`. Se ainda estiver `AGUARDANDO`, espere mais um minuto.
3. Peça para a pessoa **recarregar a página** e entrar com o e-mail e a senha que criou. Daqui em diante, os outros entram só por convite, na tela **Equipe**.

Se a pessoa disser que não foi ela quem criou a 1ª conta, ou se o log mostrar `mais de um admin`, pare e explique: alguém pode ter criado conta antes dela. Não tente consertar pelo servidor; combine com a pessoa o que fazer.

## Passo 8. A parte da pessoa, nas telas (você só orienta)

Faça nesta ordem, uma ação por vez, esperando ela confirmar:

1. **Conectar o WhatsApp:** Z-API e Evolution por QR code; Meta oficial e Zernio por chave. Com a chave salva, a Janete configura sozinha o webhook do gateway. O QR code ela lê com o celular: **WhatsApp, Configurações, Dispositivos conectados, Conectar dispositivo**.
2. **Cérebro**, um dos dois caminhos:
   - **Plano ChatGPT (usa a assinatura, sem pagar API):**
     1. Clicar em **Continue with ChatGPT**. A autorização da OpenAI abre em outra aba; a pessoa entra e autoriza com a conta dela.
     2. No fim, essa aba mostra uma página de erro, como "Não é possível acessar esse site". **Isso é esperado.** A pessoa copia o endereço inteiro da barra do navegador dessa aba (começa com `http://127.0.0.1:1456/auth/callback`).
     3. De volta ao painel, cola no campo **Endereço copiado** e clica em **Concluir conexão**, em até 5 minutos. O endereço só vale uma vez; se expirar, clicar de novo em **Continue with ChatGPT**.
     4. **Buscar modelos da conta**, escolher o **gpt-6-luna** e **Usar este plano e modelo**. Ele é o modelo recomendado: no teste de 07/12, foi o que preencheu sozinho os dados do lead (nome, empresa, e-mail, resumo) e moveu a etapa do funil. Com o gpt-6.1-terra, a Janete conversa bem, mas quase não atualiza a qualificação. Se o gpt-6-luna não aparecer na lista, escolher o mais parecido e avisar a pessoa.

     Esse endereço é de uso único e não deve ir para o chat. Se o limite do plano acabar, a Janete pausa e passa as conversas para a equipe; ela nunca troca sozinha para a API paga.
   - **Chave de API:** colar a chave da IA (OpenAI, Anthropic, OpenRouter ou Groq) direto na tela e escolher o modelo.
3. **Contexto:** contar para a Janete sobre a empresa, o cliente ideal, o preço, as objeções e quando passar para uma pessoa. Você pode ajudar a escrever o texto, mas quem cola na tela é ela.
4. **Voz (opcional):** chave da ElevenLabs na tela e escolha da voz.

## Passo 9. Teste real

Peça para a pessoa mandar uma mensagem **de outro celular** para o número conectado. Na tela **Chat** a mensagem tem que aparecer, e a Janete tem que responder no WhatsApp em poucos segundos.

Não mande mensagens para terceiros e não teste com contatos que não autorizaram.

## Entrega

Feche com um resumo do que foi comprovado, separando cada estado (um não prova o outro):

| Estado | Como foi comprovado |
|---|---|
| Connector com acesso à conta | lista de VPS real |
| VPS certa | escolhida pela pessoa, Ubuntu 24.04 ou mais recente, KVM 2+ |
| Ponte SSH | `hostname` da VPS escolhida pela ponte (ou plano B, dizendo o motivo) |
| Subdomínio apontando | `getent` devolveu o IP da VPS |
| Pacote íntegro | `sha256sum -c` com `OK` nos dois arquivos |
| Instalação | `A AI PRO Janete está no ar:` no log |
| Site com HTTPS | `site: 200` |
| Conta dona | a pessoa criou a conta na tela e o cadastro mostrou `FECHADO` |
| WhatsApp conectado | tela de conexão mostra o número |
| Cérebro | plano ChatGPT ativo com o gpt-6-luna (ou o modelo escolhido, se ele não aparecer), ou chave de API salva |
| Resposta real | mensagem de outro celular respondida |

Se algo ficou pendente (por depender da pessoa), diga qual e não declare sucesso.

No fim, pergunte se ela quer **manter** a chave da ponte (útil para atualizar e ver logs) ou **remover**. Para remover: operação de remover chave da VPS no Connector (`vps_ssh-keys_remove-virtual-machine`) ou hPanel, VPS, Chaves SSH. Não remova outras chaves.

## Se der erro

| Mensagem | Causa mais comum | O que fazer |
|---|---|---|
| `SHA-256 divergente` ou `pacote ausente` | download incompleto ou arquivos de versões diferentes | repetir o passo 5 inteiro (ele apaga os três arquivos antes de baixar) |
| `as portas 80 ou 443 já estão em uso` | outro proxy na VPS (Caddy, Traefik, n8n dos outros guias) | usar outra VPS ou liberar as portas; não derrube o outro projeto sem a pessoa decidir |
| `o certificado HTTPS falhou` | o subdomínio ainda não aponta para a VPS | conferir o passo 4, esperar alguns minutos e rodar o passo 6 de novo (ele já tenta 3 vezes) |
| `falha na transação do banco` | o banco não terminou de subir | ver `tail -20 /opt/janete/ultimo-erro-banco.log` e rodar de novo |
| `a compilação do app falhou` | falta de memória ou download interrompido | conferir `free -h` e rodar de novo |
| `o app não respondeu` | o app caiu ao subir | `docker logs --tail 50 janete-app` |
| `o nginx não respondeu` ou `configuração do nginx inválida` | conflito com outro site no nginx | `nginx -t` mostra a linha do problema |
| o cadastro continua `AGUARDANDO` depois de a pessoa criar a conta | o agendamento ainda não rodou ou falhou | esperar 2 minutos e ver `tail -5 /var/log/janete-cadastro.log`; ele tenta de novo a cada minuto |
| o Terminal fechou no meio (plano B) | aba fechada ou conexão caiu | abrir o Terminal de novo e rodar o mesmo comando |
| "Continue with ChatGPT" mostra que o endereço não é o retorno | foi copiado o endereço errado ou só um pedaço | copiar o endereço inteiro da aba que mostrou o erro, começando com `http://127.0.0.1:1456/auth/callback` |
| "Essa autorização expirou ou já foi usada" | passaram 5 minutos ou o endereço já foi colado | clicar de novo em **Continue with ChatGPT** |
| o Cérebro diz "Somente o dono configurado da instalação pode gerenciar esta conexão" | a conta que entrou não é a dona, ou a página foi aberta antes de o cadastro fechar | recarregar a página; se continuar, conferir o passo 7 |
| o Cérebro pede para reconectar o ChatGPT | o login venceu ou foi revogado na conta ChatGPT | refazer o caminho do plano ChatGPT no passo 8; as conversas do meio tempo foram para a equipe |
| convite ou "esqueci a senha" não chega por e-mail | a instalação não tem servidor de e-mail (SMTP) | no convite, botão **Copiar link** e mandar pelo WhatsApp; a senha se troca pelo ícone de chave no topo do app |

## Depois de instalado

Pela ponte (`ssh vps-janete '...'`) ou no Web Console:

| Para | Comando |
|---|---|
| Ver se está tudo de pé | `docker ps --format '{{.Names}} {{.Status}}'` |
| Ver os erros do app | `docker logs --tail 50 janete-app` |
| Reiniciar o app | `docker restart janete-app` |
| Fazer um backup agora | `sh /opt/janete/backup.sh` |
| Atualizar a Janete | os passos 5 e 6 de novo (mantém dados, domínio, chaves, a conta dona e o login do ChatGPT) |
| Desinstalar (só se a pessoa pedir com todas as letras) | `bash /opt/janete/desinstalar.sh`, no Web Console (pede para digitar `APAGAR`; os backups vão para `/root/janete-backups-DATA`) |

O backup diário fica dentro da própria VPS. Recomende à pessoa ativar também o backup da Hostinger, no painel da VPS.
