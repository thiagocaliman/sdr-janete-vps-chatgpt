import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
const api = vi.hoisted(() => vi.fn());
const navegar = vi.hoisted(() => vi.fn());
vi.mock("./navegacao", () => ({
  abrirAutorizacao: navegar,
  abrirEmOutraAba: vi.fn(),
  ehLocal: () => true,
}));
vi.mock("./configuracao.functions", () => ({ configurarChatGPT: api }));
import { CartaoPlanoChatGPT } from "./CartaoPlanoChatGPT";
import { MENSAGENS } from "./estado";
const estado = {
  selecionado: false,
  conta: "conta-falsa",
  modelo: null,
  situacao: "autorizado",
  mensagem: "Conta autorizada",
  contas: [{ id: "conta-falsa", rotulo: "dono@exemplo.invalid · teste", situacao: "autorizado" }],
};
beforeEach(() => {
  api.mockReset();
  navegar.mockReset();
  api.mockResolvedValue({ ok: true, estado });
});
it("exibe opção experimental, busca modelo e só ativa com escolha explícita", async () => {
  const selecionou = vi.fn();
  render(<CartaoPlanoChatGPT aoSelecionar={selecionou} />);
  await screen.findByText("Conta autorizada");
  expect(screen.getByText(/Usar meu plano ChatGPT/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Usar este plano e modelo" })).toBeDisabled();
  api.mockResolvedValueOnce({
    ok: true,
    estado,
    modelos: [{ id: "modelo-falso", nome: "Modelo fictício" }],
  });
  fireEvent.click(screen.getByRole("button", { name: "Buscar modelos da conta" }));
  await screen.findByRole("option", { name: "Modelo fictício" });
  fireEvent.change(screen.getByLabelText("Modelo do plano"), { target: { value: "modelo-falso" } });
  api.mockResolvedValueOnce({
    ok: true,
    estado: { ...estado, selecionado: true, modelo: "modelo-falso" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Usar este plano e modelo" }));
  await waitFor(() => expect(selecionou).toHaveBeenLastCalledWith(true));
  expect(api).toHaveBeenLastCalledWith({
    data: { acao: "ativar", conta: "conta-falsa", modelo: "modelo-falso" },
  });
  expect(screen.getByRole("button", { name: /API configurada \(paga\)/ })).toBeInTheDocument();
});
it("recusa é legível sem oferecer fallback automático", async () => {
  api.mockResolvedValue({ ok: false, mensagem: "Somente o dono pode conectar." });
  render(<CartaoPlanoChatGPT aoSelecionar={vi.fn()} />);
  expect(await screen.findByText("Somente o dono pode conectar.")).toHaveTextContent(
    "Somente o dono pode conectar.",
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(
    screen.getByText("Somente o dono pode conectar.").closest('[aria-live="polite"]'),
  ).toBeTruthy();
  expect(screen.queryByText("Consultando conexão…")).not.toBeInTheDocument();
  expect(api).toHaveBeenCalledTimes(1);
});
it("clique do dono abre autorização diretamente e conserva link sem popup", async () => {
  render(<CartaoPlanoChatGPT aoSelecionar={vi.fn()} />);
  await screen.findByText("Conta autorizada");
  api.mockResolvedValueOnce({
    ok: true,
    estado,
    url: "https://auth.openai.com/api/accounts/authorize?state=falso",
  });
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Continue with ChatGPT" })),
  );
  expect(navegar).toHaveBeenCalledWith(
    "https://auth.openai.com/api/accounts/authorize?state=falso",
  );
  expect(screen.getByRole("link", { name: "Abrir autorização no ChatGPT" })).not.toHaveAttribute(
    "target",
  );
  expect(screen.getByRole("link", { name: "Abrir autorização no ChatGPT" })).toHaveAttribute(
    "href",
    "https://auth.openai.com/api/accounts/authorize?state=falso",
  );
});

const estadoCota = {
  ...estado,
  selecionado: true,
  modelo: "modelo-configurado",
  situacao: "cota",
  mensagem: MENSAGENS.cota,
};

it("libera uma nova tentativa com o plano e modelo ativos sem consultar o catálogo", async () => {
  api.mockResolvedValueOnce({ ok: true, estado: estadoCota });
  const selecionou = vi.fn();
  render(<CartaoPlanoChatGPT aoSelecionar={selecionou} />);
  const seletorConta = screen.getByRole("combobox", { name: "Conta ChatGPT" });
  await screen.findByRole("button", { name: "Liberar nova tentativa" });
  fireEvent.change(seletorConta, { target: { value: "" } });
  expect(screen.queryByRole("button", { name: "Liberar nova tentativa" })).not.toBeInTheDocument();
  fireEvent.change(seletorConta, { target: { value: estadoCota.conta } });
  const retomar = screen.getByRole("button", { name: "Liberar nova tentativa" });
  expect(api).toHaveBeenCalledExactlyOnceWith({ data: { acao: "estado" } });
  expect(screen.queryByLabelText("Modelo do plano")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Usar este plano e modelo" })).toBeDisabled();
  const aviso = MENSAGENS.retomando;
  api.mockResolvedValueOnce({
    ok: true,
    estado: { ...estadoCota, situacao: "retomando", mensagem: aviso },
    aviso,
  });
  fireEvent.click(retomar);
  expect(await screen.findByText(aviso)).toBeVisible();
  expect(screen.queryByText(MENSAGENS.ativo)).not.toBeInTheDocument();
  expect(api).toHaveBeenCalledTimes(2);
  expect(api).toHaveBeenLastCalledWith({
    data: { acao: "retomar", conta: estadoCota.conta, modelo: estadoCota.modelo },
  });
  expect(selecionou).toHaveBeenLastCalledWith(true);
  expect(screen.queryByRole("button", { name: "Liberar nova tentativa" })).not.toBeInTheDocument();
});

it("preserva o limite e o provedor selecionado se a nova tentativa for recusada", async () => {
  api.mockResolvedValueOnce({ ok: true, estado: estadoCota });
  const selecionou = vi.fn();
  render(<CartaoPlanoChatGPT aoSelecionar={selecionou} />);
  const retomar = await screen.findByRole("button", { name: "Liberar nova tentativa" });
  const mensagem = "O plano mudou. Atualize a conexão e tente novamente.";
  api.mockResolvedValueOnce({ ok: false, mensagem });
  fireEvent.click(retomar);
  expect(await screen.findByRole("alert")).toHaveTextContent(mensagem);
  expect(screen.getByText(MENSAGENS.cota)).toBeVisible();
  expect(retomar).toBeEnabled();
  expect(selecionou).toHaveBeenCalledExactlyOnceWith(true);
  expect(api).toHaveBeenCalledTimes(2);
});

it("retoma o modelo ativo mesmo com outra opção selecionada no formulário", async () => {
  api.mockResolvedValueOnce({ ok: true, estado: estadoCota });
  render(<CartaoPlanoChatGPT aoSelecionar={vi.fn()} />);
  await screen.findByText(MENSAGENS.cota);
  api.mockResolvedValueOnce({
    ok: true,
    estado: estadoCota,
    modelos: [{ id: "modelo-rascunho", nome: "Modelo para configurar" }],
  });
  fireEvent.click(screen.getByRole("button", { name: "Buscar modelos da conta" }));
  await screen.findByRole("option", { name: "Modelo para configurar" });
  fireEvent.change(screen.getByLabelText("Modelo do plano"), {
    target: { value: "modelo-rascunho" },
  });
  api.mockResolvedValueOnce({
    ok: true,
    estado: { ...estadoCota, situacao: "retomando", mensagem: MENSAGENS.retomando },
  });
  fireEvent.click(screen.getByRole("button", { name: "Liberar nova tentativa" }));
  await waitFor(() =>
    expect(api).toHaveBeenLastCalledWith({
      data: { acao: "retomar", conta: estadoCota.conta, modelo: estadoCota.modelo },
    }),
  );
});

it("oferece reconexão à conta expirada sem ativar a API paga", async () => {
  api.mockResolvedValueOnce({
    ok: true,
    estado: { ...estadoCota, situacao: "expirado", mensagem: MENSAGENS.expirado },
  });
  const selecionou = vi.fn();
  render(<CartaoPlanoChatGPT aoSelecionar={selecionou} />);
  const reconectar = await screen.findByRole("button", { name: "Reconectar conta ChatGPT" });
  expect(screen.getByText(MENSAGENS.expirado)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Liberar nova tentativa" })).not.toBeInTheDocument();
  const url = "https://auth.openai.com/api/accounts/authorize?state=reconectar-falso";
  api.mockResolvedValueOnce({ ok: true, estado: estadoCota, url });
  fireEvent.click(reconectar);
  await waitFor(() => expect(navegar).toHaveBeenCalledWith(url));
  expect(api).toHaveBeenLastCalledWith({
    data: { acao: "entrar", conta: estadoCota.conta, consentir: false },
  });
  expect(api).toHaveBeenCalledTimes(2);
  expect(selecionou).toHaveBeenLastCalledWith(true);
});
