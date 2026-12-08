// Operações offline de armazenamento. O destino deve ser informado de forma explícita.
import {
  ErroOperacaoCofre,
  fazerBackupCofre,
  recuperarTrava,
  restaurarCofre,
} from "../src/features/chatgpt/cofre.server";

const [acao, origem, destino, ...extras] = process.argv.slice(2);
const mensagens = {
  trava_ativa:
    "O processo que registrou a trava ainda existe ou não pôde ser verificado. A trava foi preservada.",
  trava_invalida:
    "A trava não identifica um processo deste host. Consulte o procedimento offline no guia do cofre.",
  recuperacao_em_andamento:
    "Já existe uma recuperação para esta trava. Confira se ela ainda está em execução.",
  backup_de_outro_host:
    "Este backup identifica outro host. Use a restauração apenas na mesma instalação.",
};

try {
  if (!process.execArgv.includes("--no-env-file") || !origem || extras.length) {
    throw new Error("uso");
  }
  process.umask(0o077);
  switch (acao) {
    case "recuperar-trava":
      if (destino) throw new Error("uso");
      console.log(
        (await recuperarTrava(origem))
          ? "Trava interrompida liberada."
          : "Nenhuma trava para recuperar.",
      );
      break;
    case "backup":
      if (!destino) throw new Error("uso");
      await fazerBackupCofre(origem, destino);
      console.log("Backup do cofre validado e gravado em pasta privada.");
      break;
    case "restaurar":
      if (!destino) throw new Error("uso");
      await restaurarCofre(origem, destino);
      console.log("Cofre restaurado em pasta nova. Use-o apenas para retomar a mesma instalação.");
      break;
    default:
      throw new Error("uso");
  }
} catch (erro) {
  if (erro instanceof ErroOperacaoCofre) console.error(mensagens[erro.codigo]);
  else if (erro instanceof Error && erro.message === "uso")
    console.error(
      "Uso: bun --no-env-file scripts/chatgpt-cofre.ts recuperar-trava /cofre | backup /cofre /backup-novo | restaurar /backup /cofre-novo",
    );
  else
    console.error(
      "Operação recusada. Confira caminhos absolutos, permissões privadas, destinos novos e a integridade dos arquivos.",
    );
  process.exitCode = 1;
}
