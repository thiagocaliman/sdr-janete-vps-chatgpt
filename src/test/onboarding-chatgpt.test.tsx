import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MENSAGENS, type EstadoPublico } from "@/features/chatgpt/estado";
import { Onboarding, type PropsEtapa } from "@/features/onboarding/Onboarding";
import {
  CHAVE_SESSION_STORAGE,
  ESTADO_INICIAL,
  gravarEstadoOnboarding,
  lerEstadoOnboarding,
  limparEstadoOnboarding,
  type Etapa,
} from "@/features/onboarding/estado";
import type { PlanoOnboarding } from "@/features/onboarding/plano";
import {
  criarDadosOnboardingMemoria,
  NADA_GRAVADO,
  type GravadoOnboarding,
} from "@/features/plataforma/dados/onboarding";

const { configurar, abrirAutorizacao, lerPlano, salvarChave, concluir } = vi.hoisted(() => ({
  configurar: vi.fn(),
  abrirAutorizacao: vi.fn(),
  lerPlano: vi.fn(),
  salvarChave: vi.fn(),
  concluir: vi.fn(),
}));

vi.mock("@/features/chatgpt/configuracao.functions", () => ({ configurarChatGPT: configurar }));
vi.mock("@/features/chatgpt/navegacao", () => ({
  abrirAutorizacao,
  abrirEmOutraAba: vi.fn(),
  ehLocal: () => true,
}));
vi.mock("@/features/chatgpt/planoOnboarding.functions", () => ({ lerPlanoOnboarding: lerPlano }));
vi.mock("@/components/janete/VooJanete", async (original) => ({
  ...(await original<typeof import("@/components/janete/VooJanete")>()),
  movimentoReduzido: () => true,
}));
vi.mock("@/features/onboarding/despertar", () => ({ EtapaDespertar: etapaFalsa("Despertou") }));
vi.mock("@/features/onboarding/voz", () => ({ EtapaVoz: etapaFalsa("Voz") }));
vi.mock("@/features/onboarding/conversa", () => ({ EtapaConversa: etapaFalsa("Conversa") }));
vi.mock("@/features/onboarding/preparando", () => ({ EtapaPreparando: etapaFalsa("Preparo") }));
vi.mock("@/features/plataforma/dados/onboarding", async (original) => ({
  ...(await original<typeof import("@/features/plataforma/dados/onboarding")>()),
  useDadosOnboardingBanco: () =>
    criarDadosOnboardingMemoria({ gravado, salvarChaveIA: salvarChave, concluir }),
}));

function etapaFalsa(titulo: string) {
  return ({ avancar }: PropsEtapa) => (
    <>
      <h1>{titulo}</h1>
      <button type="button" onClick={avancar}>
        Continuar {titulo}
      </button>
    </>
  );
}

const MODELO = { id: "modelo-falso", nome: "Modelo de teste" };
const CONTA = "bbec5763-0eb8-4e67-8964-4cd1c2ccc011";
const URL_OAUTH = "https://auth.openai.com/api/accounts/authorize?state=estado-de-teste";
const CONEXAO = { gateway: "meta", nome: "+55 11 0000-0000" } as const;
const CHAVE_PAGA = { provedor: "anthropic", modelo: "claude-teste", ultimos4: "a123" } as const;

let gravado: GravadoOnboarding;
let dono: boolean;
let estadoPlano: EstadoPublico;

function definirPlano(situacao: EstadoPublico["situacao"], selecionado = false) {
  const temConta = ["autorizado", "ativo", "expirado", "cota"].includes(situacao);
  estadoPlano = {
    situacao,
    mensagem: MENSAGENS[situacao],
    selecionado,
    conta: temConta ? CONTA : null,
    modelo: selecionado ? MODELO.id : null,
    contas: temConta ? [{ id: CONTA, rotulo: "Conta fictícia", situacao }] : [],
  };
}

function montar(etapa?: Etapa, aoConcluir = vi.fn()) {
  if (etapa) gravarEstadoOnboarding({ ...ESTADO_INICIAL, etapa });
  return render(<Onboarding aoConcluir={aoConcluir} />);
}

function planoBotao() {
  return screen.findByRole("button", { name: /^Usar meu plano ChatGPT/ });
}

function proximo() {
  return screen.getByRole("button", { name: "Próximo" });
}

beforeEach(() => {
  limparEstadoOnboarding();
  vi.resetAllMocks();
  gravado = { ...NADA_GRAVADO, conexao: CONEXAO };
  dono = true;
  definirPlano("desconectado");
  concluir.mockResolvedValue({ ok: true, valor: "2026-12-06T10:00:00.000Z" });
  lerPlano.mockImplementation(async (): Promise<PlanoOnboarding> => ({
    dono,
    saude: {
      selecionado: estadoPlano.selecionado,
      situacao: estadoPlano.situacao,
      modelo: estadoPlano.modelo,
      mensagem: estadoPlano.mensagem,
      ok: estadoPlano.selecionado && estadoPlano.situacao === "ativo",
      atendimentoBloqueado: true,
    },
  }));
  configurar.mockImplementation(async ({ data: { acao } }) => {
    if (acao === "ativar") definirPlano("ativo", true);
    if (acao === "api") definirPlano("cota");
    return {
      ok: true,
      estado: estadoPlano,
      ...(acao === "entrar" ? { url: URL_OAUTH } : {}),
      ...(acao === "modelos" ? { modelos: [MODELO] } : {}),
    };
  });
});

describe("onboarding com plano ChatGPT", () => {
  it("retoma após o OAuth e conclui sem chave só depois de ativar um modelo", async () => {
    const antes = montar("cerebro");
    fireEvent.click(await planoBotao());
    fireEvent.click(await screen.findByRole("button", { name: "Continue with ChatGPT" }));
    await waitFor(() => expect(abrirAutorizacao).toHaveBeenCalledWith(URL_OAUTH));
    expect(configurar).toHaveBeenCalledWith({
      data: { acao: "entrar", consentir: false, onboarding: true },
    });
    antes.unmount();

    definirPlano("autorizado");
    const aoConcluir = vi.fn();
    montar(undefined, aoConcluir);
    await screen.findByText(MENSAGENS.autorizado);
    expect(proximo()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Buscar modelos da conta" }));
    await screen.findByRole("option", { name: MODELO.nome });
    fireEvent.change(screen.getByLabelText("Modelo do plano"), { target: { value: MODELO.id } });
    expect(proximo()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Usar este plano e modelo" }));
    await waitFor(() => expect(proximo()).toBeEnabled());
    fireEvent.click(proximo());
    await screen.findByRole("heading", { name: "Despertou" });

    expect(lerEstadoOnboarding().cerebro).toEqual({
      provedor: "chatgpt",
      modelo: MODELO.id,
      ultimos4: null,
    });
    expect(window.sessionStorage.getItem(CHAVE_SESSION_STORAGE)).not.toContain(CONTA);
    expect(window.sessionStorage.getItem(CHAVE_SESSION_STORAGE)).not.toContain(URL_OAUTH);
    for (const etapa of ["Despertou", "Voz", "Conversa", "Preparo"]) {
      fireEvent.click(screen.getByRole("button", { name: `Continuar ${etapa}` }));
    }
    await waitFor(() => expect(aoConcluir).toHaveBeenCalledOnce());
    expect(concluir).toHaveBeenCalledOnce();
    expect(salvarChave).not.toHaveBeenCalled();
  });

  it("retoma a recusa e só volta às opções se a pessoa pedir", async () => {
    const antes = montar("cerebro");
    fireEvent.click(await planoBotao());
    fireEvent.click(await screen.findByRole("button", { name: "Continue with ChatGPT" }));
    await waitFor(() => expect(abrirAutorizacao).toHaveBeenCalledOnce());
    antes.unmount();

    definirPlano("recusado");
    montar();
    await screen.findByText(MENSAGENS.recusado);
    expect(proximo()).toBeDisabled();
    expect(configurar.mock.calls.some(([{ data }]) => data.acao === "api")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Voltar às opções" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Usar uma chave de API/ }));
    expect(await screen.findByRole("button", { name: /^Anthropic/ })).toBeVisible();
    expect(salvarChave).not.toHaveBeenCalled();
  });

  it("volta ao plano com cota ao recarregar, mesmo com uma chave paga ativa", async () => {
    definirPlano("cota", true);
    gravado.cerebro = CHAVE_PAGA;
    montar("preparando");
    await screen.findByText(MENSAGENS.cota);
    expect(proximo()).toBeDisabled();
    expect(screen.queryByText("Chave aceita")).not.toBeInTheDocument();
    expect(concluir).not.toHaveBeenCalled();
    expect(configurar.mock.calls.some(([{ data }]) => data.acao === "api")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Usar chave de API/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^Usar uma chave de API/ }));
    expect(await screen.findByText("Chave aceita")).toBeVisible();
    expect(configurar.mock.calls.some(([{ data }]) => data.acao === "api")).toBe(true);
    fireEvent.click(proximo());
    await screen.findByRole("heading", { name: "Despertou" });
    expect(lerEstadoOnboarding().cerebro).toEqual(CHAVE_PAGA);
  });

  it("verifica a saúde novamente ao avançar se o plano expirou após a leitura inicial", async () => {
    definirPlano("ativo", true);
    montar("cerebro");
    await waitFor(() => expect(proximo()).toBeEnabled());
    definirPlano("expirado", true);
    fireEvent.click(proximo());
    expect(await screen.findByRole("alert")).toHaveTextContent(MENSAGENS.expirado);
    expect(proximo()).toBeDisabled();
    expect(lerEstadoOnboarding().etapa).toBe("cerebro");
  });

  it("mantém a opção API disponível para admin que não é o dono, quando a API é o provedor", async () => {
    dono = false;
    montar("cerebro");
    expect(await screen.findByRole("button", { name: /^Anthropic/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: /ChatGPT/ })).not.toBeInTheDocument();
    expect(configurar).not.toHaveBeenCalled();
  });

  it("não reaproveita um plano selecionado para concluir com um admin diferente do dono", async () => {
    dono = false;
    definirPlano("ativo", true);
    gravado.cerebro = CHAVE_PAGA;
    montar("preparando");
    expect(await screen.findByText("Plano ChatGPT selecionado")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Próximo" })).not.toBeInTheDocument();
    expect(configurar).not.toHaveBeenCalled();
    expect(concluir).not.toHaveBeenCalled();
  });

  it("preserva a etapa de WhatsApp mesmo quando o plano está ativo", async () => {
    definirPlano("ativo", true);
    gravado.conexao = null;
    montar("preparando");
    await screen.findByText("Passo 1 de 7, WhatsApp (atual)");
    expect(lerEstadoOnboarding().etapa).toBe("conexao");
    expect(configurar).not.toHaveBeenCalled();
    expect(concluir).not.toHaveBeenCalled();
  });
});
