// Utilitário offline; não abre OAuth, não chama a OpenAI e não ativa o plano.
// Executar com Bun na instalação de destino, após transferência segura por SSH.
import { alterarCofre, importarRegistro } from "../src/features/chatgpt/cofre.server";
const [acao, pasta, registro] = process.argv.slice(2);
try {
  if (acao === "preparar-host") {
    const host = await alterarCofre((v) => v.hostId);
    console.log(`Host preparado: ${host}`);
  } else if (acao === "importar" && pasta) {
    await importarRegistro(pasta, registro);
    console.log("Registro importado. Host do destino preservado. Escolha o modelo no Cérebro.");
  } else {
    console.error(
      "Uso: bun scripts/chatgpt-credenciais.ts preparar-host | importar PASTA_PROTEGIDA [REGISTRO]",
    );
    process.exitCode = 1;
  }
} catch {
  console.error(
    "Operação recusada. Confira permissões e integridade do cofre protegido; nenhum segredo foi exibido.",
  );
  process.exitCode = 1;
}
