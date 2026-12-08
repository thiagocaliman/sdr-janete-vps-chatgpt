# Operação do cofre ChatGPT

O cofre usa a pasta indicada por `JANETE_CHATGPT_DIR`. Mantenha essa pasta em armazenamento local persistente e privado. Os processos que acessam o mesmo cofre devem executar como o mesmo usuário, no mesmo host e no mesmo namespace de processos.

Os comandos abaixo rodam na raiz do código com Bun. Substitua os caminhos de exemplo por caminhos absolutos da instalação. Use a conta do sistema que possui o cofre. As operações são locais.

## Retomar após uma queda

Quando o processo da Janete cai durante uma escrita ou renovação, a trava pode permanecer. Pare o supervisor que reinicia a Janete e confirme no serviço ou gerenciador de processos que a instância em questão foi encerrada. Em seguida, rode:

```sh
bun --no-env-file scripts/chatgpt-cofre.ts recuperar-trava /caminho/privado/cofre
```

O comando pede ao sistema operacional uma verificação do PID registrado pela trava. Só libera a trava quando ela é deste host e o sistema confirma que o PID não existe. Se o PID ainda existir, inclusive se tiver sido reaproveitado, confira os processos da instalação antes de qualquer intervenção. Uma falha anterior pode ter consumido o token de renovação sem gravar o novo. Se a sessão expirar ao retomar, reconecte a conta pelo Cérebro.

Uma trava antiga pode ser um diretório `.lock` vazio, sem PID registrado. Uma recuperação interrompida também pode deixar um arquivo `.recuperando-<id>`. Para tratar esses casos, primeiro desligue todos os processos que usam a pasta, inclusive o servidor em outros terminais e eventuais utilitários de credenciais. Com a pasta comprovadamente em uso exclusivo do operador, confira o tipo, proprietário e permissões do item antes de mover somente a trava legada ou a guarda interrompida para uma pasta privada de diagnóstico. Em seguida, rode novamente o comando acima e só então reinicie o serviço. Caso não consiga estabelecer uso exclusivo, mantenha a trava e investigue o processo ou restaure para outra pasta quando a instância puder ser parada.

## Fazer backup

```sh
bun --no-env-file scripts/chatgpt-cofre.ts backup /caminho/privado/cofre /caminho/privado/backup-novo
```

Escolha um destino ainda inexistente. O comando espera as demais gravações terminarem, valida o conteúdo cifrado e só então grava o backup. O pacote contém `cofre.enc`, `chave` e o marcador `backup.json`. O marcador é gravado por último. A pasta fica com permissão 0700 e os arquivos com 0600.

A chave do backup permite decifrar as credenciais. Guarde a pasta inteira em armazenamento privado com criptografia e controle de acesso. Faça o backup novamente depois de alterações importantes na sessão. Se a operação for interrompida, use outro destino novo para repetir.

## Restaurar a mesma instalação

1. Pare a Janete e o supervisor da instância original, inclusive quaisquer workers que usem esse cofre.
2. Execute a restauração para um caminho ainda inexistente no mesmo host.

   ```sh
   bun --no-env-file scripts/chatgpt-cofre.ts restaurar /caminho/privado/backup /caminho/privado/cofre-restaurado
   ```

3. Aponte `JANETE_CHATGPT_DIR` ao caminho restaurado na configuração da mesma instalação. Reinicie a Janete e confira o Cérebro. O backup pode conter um token anterior a uma renovação ou revogação. Nesse caso, peça ao dono para autorizar de novo no próprio navegador.

A cópia mantém o identificador da instalação e as credenciais registradas no momento do backup. Use somente uma instância com esse conjunto de credenciais. Transferir apenas um registro para um host novo usa o procedimento de importação já existente, descrito em [Experimento ChatGPT](../EXPERIMENTO-CHATGPT.md).
