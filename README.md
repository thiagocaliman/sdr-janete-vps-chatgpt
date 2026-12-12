# AI PRO Janete

A Janete é uma SDR de WhatsApp com inteligência artificial: atende os leads que chegam no seu WhatsApp, qualifica, responde em texto ou em áudio com voz natural, move cada lead no funil e passa a conversa para a sua equipe quando precisa de uma pessoa.

Tudo roda na **sua própria VPS**: o app, o banco de dados e os arquivos. Você não paga mensalidade de plataforma, só a VPS e a inteligência artificial.

Nesta versão, a Janete pode pensar com o **seu plano ChatGPT**: a dona do app entra com a conta dela e as respostas em texto usam a assinatura, sem chave de API paga. Quem preferir continua podendo usar uma chave de API.

## O que vem pronto

- **Chat** com todas as conversas do WhatsApp, em tempo real, com áudio, imagem e documento.
- **Kanban** do funil (Novo, Em qualificação, Qualificado, Em negociação, Ganho, Perdido).
- **Contatos** com resumo e anotações que a Janete escreve sozinha.
- **Dashboard** com conversas, tempo de resposta, funil e custo da inteligência artificial.
- **Equipe**: convide pessoas como admin ou atendente; a Janete passa a conversa para quem está livre.
- **Contexto**: tudo o que a Janete sabe sobre a sua empresa, com histórico de versões.
- **Configuração**: WhatsApp (Z-API, Evolution, Meta oficial ou Zernio), o cérebro (plano ChatGPT, ou chave da OpenAI, Anthropic, OpenRouter ou Groq) e a voz (ElevenLabs).
- Modo claro e escuro, troca de senha e backup diário automático.

## Instalar

**Jeito mais fácil: com o seu agente de IA.** Se você usa ChatGPT, Claude, Claude Code, Codex ou um editor com o **Hostinger Connector**, baixe o arquivo [GUIA-JANETE-AGENTE-HOSTINGER.md](GUIA-JANETE-AGENTE-HOSTINGER.md), anexe numa conversa nova e mande o pedido que está no topo dele. O agente lista as suas VPS, aponta o subdomínio e roda a instalação sozinho, por uma chave de acesso que fica só no seu computador.

**WhatsApp pela Evolution API (opcional).** Para conectar um número por QR code com a Evolution na mesma VPS da Janete, use o guia separado [GUIA-EVOLUTION-AGENTE-HOSTINGER.md](GUIA-EVOLUTION-AGENTE-HOSTINGER.md): anexe no seu agente depois que a Janete estiver no ar e mande o pedido que está no topo dele. Quem usa Z-API, Meta oficial ou Zernio não precisa dele.

Para fazer sozinho, você precisa de:

1. Uma VPS **Ubuntu 24.04 ou mais recente** (na Hostinger, a KVM 2 ou maior).
2. Um **domínio ou subdomínio** apontando para o IP da VPS (registro A), por exemplo `janete.seudominio.com.br`.

Abra o **Web Console** da VPS no painel da Hostinger e cole:

```bash
mkdir -p /root/pacote-janete && cd /root/pacote-janete && rm -f instalar.sh janete.tar.gz SHA256SUMS
for f in instalar.sh janete.tar.gz SHA256SUMS; do curl -fsSLO https://github.com/thiagocaliman/sdr-janete-vps-chatgpt/releases/latest/download/$f; done
sha256sum -c SHA256SUMS && bash instalar.sh
```

A terceira linha confere se os arquivos baixados estão íntegros (tem que aparecer `OK` nos dois) e só então instala.

O instalador pergunta o domínio e o seu e-mail e faz o resto sozinho, em uns 15 a 30 minutos (a maior parte é download):

- instala o Docker, o nginx e o certificado HTTPS gratuito;
- sobe o Supabase próprio (banco, login, arquivos e tempo real), fechado para a internet;
- cria o banco da Janete;
- compila e publica o app;
- prepara o cofre que guarda o login do ChatGPT, cifrado;
- liga o backup diário.

No fim ele mostra o endereço. Abra e crie a sua conta na hora: a **primeira conta vira a dona do app** e, um minuto depois, o cadastro público fecha sozinho. Depois siga o passo a passo da tela.

## Atualizar

Rode os mesmos comandos de instalação de novo. Eles baixam a versão nova e recompilam, sem mexer nos seus dados, nas suas chaves nem no login do ChatGPT.

## Backup

Todo dia às 03:00 (horário de Brasília) o servidor guarda uma cópia em `/opt/janete/backups`, mantendo os últimos 14 dias. Cada arquivo tem o banco inteiro, as mídias e a configuração.

Para fazer um backup na hora:

```bash
/opt/janete/backup.sh
```

Os backups ficam na própria VPS. Para se proteger de perder a VPS inteira, baixe uma cópia de vez em quando ou ative os backups da Hostinger.

## Desinstalar

```bash
bash /opt/janete/desinstalar.sh
```

Ele pede para você digitar `APAGAR` e remove só a Janete: o app, o Supabase dela (com o banco e as conversas), a pasta `/opt/janete`, o site no nginx, o certificado HTTPS e os agendamentos. O Docker, o nginx, o certbot e os outros projetos da VPS não são tocados. Os backups são guardados em `/root/janete-backups-DATA` antes de apagar.

Para instalar de novo depois, rode os comandos de instalação.

## Onde fica cada coisa

| Caminho | O que é |
|---|---|
| `/opt/janete/codigo` | o código do app |
| `/opt/janete/app-atual` | o app compilado que está no ar (a versão anterior fica em `app-anterior`) |
| `/opt/janete/supabase` | o Supabase (banco, login, arquivos) |
| `/opt/janete/app.env` | a configuração do app (tem chaves: não compartilhe) |
| `/opt/janete/chatgpt` | o cofre cifrado com o login do ChatGPT (não copie nem apague) |
| `/opt/janete/backups` | os backups diários |

Comandos úteis:

```bash
docker logs --tail 50 janete-app
```

```bash
docker restart janete-app
```

## Para quem quer mexer no código

- Stack: TanStack Start (React 19 com renderização no servidor), Vite, Tailwind 4, React Query e Supabase.
- `src/`: o app. `banco/`: a estrutura e os dados iniciais do banco. `instalacao/`: o instalador. `scripts/`: o empacotador e as ferramentas do cofre.
- Testes: `bun install` e depois `bunx vitest run`.
- O instalador só aceita o pacote fechado sobre um commit. Para gerar um pacote do seu código: `python3 scripts/empacotar.py` (sai em `dist/`).
- A operação do cofre do ChatGPT (backup e restauração) está em [docs/operacao-cofre.md](docs/operacao-cofre.md).
- Licença MIT.
