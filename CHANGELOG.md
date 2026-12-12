# Histórico de mudanças

## 1.0.2 (12/12/2026)

- **Ubuntu mais recente:** a Janete passa a instalar no Ubuntu 24.04 ou mais novo (26.04, 26.10...), não só no 24.04. Testada de ponta a ponta no 26.04 (Janete, Evolution, WhatsApp e plano ChatGPT). Sistemas mais antigos, como o 22.04, continuam recusados com a explicação de como trocar.
- **Docker:** se a versão do Ubuntu não tiver o pacote do Docker, o instalador usa o repositório oficial do Docker.

## 1.0.1 (11/12/2026)

- **Reinstalação no mesmo endereço:** quem abria o app com um login antigo guardado no navegador via "Esta página não carregou". Agora o app sai dessa conta sozinho e mostra a tela de entrar.
- **Guia do agente:** o comando que inicia a instalação devolve o terminal na hora, em vez de ficar preso até o fim.

## 1.0.0 (08/12/2026)

Primeira versão pública da AI PRO Janete com plano ChatGPT.

- **Cérebro pelo plano ChatGPT:** a dona do app entra com a conta ChatGPT dela e as respostas em texto usam a assinatura, sem chave de API paga. A chave de API continua disponível como alternativa.
- **Login guardado em cofre cifrado** na VPS, com renovação automática, desconexão pelo painel e inclusão no backup diário.
- **Sem cobrança surpresa:** se o limite do plano acabar, a Janete pausa e passa as conversas para a equipe. Ela nunca troca sozinha para a API paga.
- **Instalação por pacote conferido:** o instalador, o pacote do app e as somas SHA-256 são publicados juntos em Releases, e o instalador recusa um pacote alterado.
- **Conta dona criada na tela:** a primeira conta vira a dona do app, e o cadastro público fecha sozinho um minuto depois.
- **Atualização segura:** backup antes de atualizar, migração do banco em transação e retorno ao app anterior se o novo não responder.
- **Guias para agentes de IA** com o Hostinger Connector: instalação da Janete e, como opção, da Evolution API na mesma VPS.

Voz e transcrição de áudio continuam nos provedores próprios (ElevenLabs e a chave de API), não no plano ChatGPT.
