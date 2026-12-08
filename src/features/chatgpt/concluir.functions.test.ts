// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ saude: vi.fn(), rpc: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const b = { middleware: () => b, handler: (fn: unknown) => fn };
    return b;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./saude.server", () => ({ saudePlanoServidor: mocks.saude }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.rpc } }));
import { concluirOnboardingVerificado } from "./concluir.functions";
const chamar = concluirOnboardingVerificado as unknown as (p: {
  context: { userId: string; supabase: { rpc: ReturnType<typeof vi.fn> } };
  data: { p_plano: boolean; p_usuario: string };
}) => Promise<{ data: string | null; error: { message: string } | null }>;
function concluir(userId = "dono", admin = true) {
  return chamar({
    context: { userId, supabase: { rpc: vi.fn().mockResolvedValue({ data: admin }) } },
    data: { p_plano: true, p_usuario: "dono-forjado" },
  });
}
beforeEach(() => {
  vi.stubEnv("JANETE_CHATGPT_OWNER_ID", "dono");
  mocks.saude.mockReset().mockResolvedValue({ selecionado: true, ok: true });
  mocks.rpc.mockReset().mockResolvedValue({ data: "data-confirmada" });
});
afterEach(() => vi.unstubAllEnvs());
it("recusa não admin antes da leitura do cofre", async () => {
  expect((await concluir("dono", false)).error?.message).toBe("sem_acesso");
  expect(mocks.saude).not.toHaveBeenCalled();
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("impede outro admin de concluir pelo plano do dono", async () => {
  expect((await concluir("outro")).error?.message).toBe("sem_acesso");
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("plano indisponível não usa chave como alternativa", async () => {
  mocks.saude.mockResolvedValue({ selecionado: true, ok: false });
  expect((await concluir()).error?.message).toBe("sem_permissao");
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it.each([true, false])("o servidor decide identidade e escolha do plano (%s)", async (plano) => {
  mocks.saude.mockResolvedValue({ selecionado: plano, ok: plano });
  expect((await concluir()).data).toBe("data-confirmada");
  expect(mocks.rpc).toHaveBeenCalledWith("concluir_onboarding_verificado", {
    p_usuario: "dono",
    p_plano: plano,
  });
});
it("não revela a mensagem interna inteira do banco", async () => {
  mocks.rpc.mockResolvedValue({ error: { message: "detalhe interno" } });
  expect((await concluir()).error?.message).toBe("falha");
});
