import { lerCofre, type Cofre } from "./cofre.server";
import { MENSAGENS, type SaudePlano } from "./saude";
export function resumirSaudePlano(
  v: Cofre,
  atendimentoBloqueado: boolean,
  agora = Date.now(),
): SaudePlano & { situacao: Cofre["situacao"] } {
  const conta = v.registros.find((r) => r.id === v.conta);
  let situacao = v.situacao;
  if (v.selecionado) {
    if (!conta?.accessToken || (conta.expiresAt <= agora && !conta.refreshToken))
      situacao = "expirado";
    else if (
      !conta.scopes.includes("chatgpt.tokens.use.direct") ||
      !conta.scopes.includes("resource.invoke")
    )
      situacao = "sem_permissao";
    else if (!v.modelo) situacao = "autorizado";
  }
  return {
    selecionado: v.selecionado,
    modelo: v.modelo,
    situacao,
    ok: v.selecionado && (situacao === "ativo" || situacao === "retomando") && !!v.modelo,
    mensagem: MENSAGENS[situacao],
    atendimentoBloqueado,
  };
}
export async function saudePlanoServidor(): Promise<SaudePlano> {
  const bloqueado = [
    "JANETE_ENVIO_LIBERADO",
    "JANETE_WEBHOOK_LIBERADO",
    "JANETE_MOTOR_LIGADO",
  ].some((k) => process.env[k] !== "sim");
  try {
    return resumirSaudePlano(await lerCofre(), bloqueado);
  } catch {
    return {
      selecionado: true,
      modelo: null,
      situacao: "armazenamento",
      ok: false,
      mensagem: MENSAGENS.armazenamento,
      atendimentoBloqueado: bloqueado,
    };
  }
}
