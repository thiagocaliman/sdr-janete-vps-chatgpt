import { alterarCofre } from "./cofre.server";
import { ErroChatGPT } from "./erros.server";
import { resumirSaudePlano } from "./saude.server";
import { MENSAGENS } from "./estado";
import {
  estadoPublico,
  iniciarLogin,
  iniciarLoginRemoto,
  concluirLoginColado,
  listarModelosChatGPT,
  desconectar,
  registrarFalha,
} from "./oauth.server";

export async function executarConfiguracao(
  data: {
    acao: "estado" | "entrar" | "colar" | "modelos" | "ativar" | "retomar" | "api" | "sair";
    conta?: string | undefined;
    endereco?: string | undefined;
    modelo?: string | undefined;
    onboarding?: boolean | undefined;
    consentir?: boolean | undefined;
  },
  requestUrl: string,
  origin: string | null,
) {
  try {
    if (data.acao === "entrar") {
      // Callback oficial é loopback. Não iniciar silenciosamente um listener na VPS.
      const local = (url: string) =>
        ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
      // O pedido precisa vir do próprio painel, pelo mesmo endereço em que ele está aberto.
      if (
        !origin ||
        !["http:", "https:"].includes(new URL(origin).protocol) ||
        new URL(requestUrl).host !== new URL(origin).host
      )
        throw new ErroChatGPT("local");
      if (!local(requestUrl) || !local(origin) || new URL(requestUrl).origin !== origin)
        // Painel aberto pelo domínio (VPS): o dono cola o endereço de retorno no painel.
        return {
          ok: true as const,
          url: await iniciarLoginRemoto(data.conta, data.consentir),
          colar: true as const,
          estado: await estadoPublico(),
        };
      const retorno = new URL(data.onboarding ? "/onboarding" : "/app/configuracao", origin).href;
      return {
        ok: true as const,
        url: await iniciarLogin(data.conta, data.consentir, retorno),
        estado: await estadoPublico(),
      };
    }
    if (data.acao === "colar") {
      if (!data.endereco) throw new ErroChatGPT("colado");
      await concluirLoginColado(data.endereco);
      return { ok: true as const, estado: await estadoPublico() };
    }
    if (data.acao === "retomar") {
      // O catálogo não comprova saldo. Só a próxima inferência normal confirma a cota.
      await alterarCofre((v) => {
        if (
          !v.selecionado ||
          !v.conta ||
          !v.modelo ||
          v.situacao !== "cota" ||
          data.conta !== v.conta ||
          data.modelo !== v.modelo
        )
          throw new ErroChatGPT("protocolo");
        const saude = resumirSaudePlano(v, false);
        if (saude.situacao !== "cota")
          throw new ErroChatGPT(saude.situacao === "sem_permissao" ? "sem_permissao" : "expirado");
        v.situacao = "retomando";
        delete v.diagnostico;
      });
      return { ok: true as const, estado: await estadoPublico(), aviso: MENSAGENS.retomando };
    }
    if (data.acao === "modelos") {
      if (!data.conta) throw new ErroChatGPT("desconectado");
      return {
        ok: true as const,
        modelos: await listarModelosChatGPT(data.conta),
        estado: await estadoPublico(),
      };
    }
    if (data.acao === "ativar") {
      if (!data.conta || !data.modelo) throw new ErroChatGPT("protocolo");
      const modelos = await listarModelosChatGPT(data.conta);
      if (!modelos.some((m) => m.id === data.modelo)) throw new ErroChatGPT("protocolo");
      await alterarCofre((v) => {
        v.conta = data.conta!;
        v.modelo = data.modelo!;
        v.selecionado = true;
        v.situacao = "ativo";
        delete v.diagnostico;
      });
    }
    if (data.acao === "api")
      await alterarCofre((v) => {
        v.selecionado = false;
      });
    let aviso: string | undefined;
    if (data.acao === "sair") {
      if (!data.conta) throw new ErroChatGPT("desconectado");
      const ok = await desconectar(data.conta);
      aviso = ok
        ? "Sessão encerrada."
        : "Tokens locais apagados. A revogação remota não foi confirmada; desconecte o aplicativo nas configurações do ChatGPT.";
    }
    return { ok: true as const, estado: await estadoPublico(), ...(aviso ? { aviso } : {}) };
  } catch (e) {
    const situacao = e instanceof ErroChatGPT ? e.situacao : "indisponivel";
    if (
      data.acao !== "estado" &&
      data.acao !== "entrar" &&
      data.acao !== "colar" &&
      data.acao !== "retomar"
    )
      await registrarFalha(e, data.conta).catch(() => {});
    return { ok: false as const, mensagem: MENSAGENS[situacao] };
  }
}
