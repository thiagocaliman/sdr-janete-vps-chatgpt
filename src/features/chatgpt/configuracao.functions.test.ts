// @vitest-environment node
import { beforeEach, afterEach, expect, it, vi } from "vitest";
const st = vi.hoisted(() => ({ executar: vi.fn(), url: "http://127.0.0.1:8080/_serverFn/teste" }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const b = { middleware: () => b, validator: () => b, handler: (fn: unknown) => fn };
    return b;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => new Request(st.url, { headers: { origin: "http://127.0.0.1:8080" } }),
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./configuracao.server", () => ({ executarConfiguracao: st.executar }));
const { configurarChatGPT } = await import("./configuracao.functions");
const chamar = configurarChatGPT as unknown as (args: {
  data: { acao: string };
  context: { userId: string; supabase: { rpc: ReturnType<typeof vi.fn> } };
}) => Promise<unknown>;
beforeEach(() => {
  st.executar.mockReset();
  st.executar.mockResolvedValue({ ok: true });
  vi.stubEnv("JANETE_CHATGPT_OWNER_ID", "dono-falso");
});
afterEach(() => vi.unstubAllEnvs());
it.each(["atendente-falsa", "outro-admin"])(
  "%s não inicia OAuth nem lê credenciais",
  async (userId) => {
    const rpc = vi.fn().mockResolvedValue({ data: true });
    expect(
      await chamar({ data: { acao: "entrar" }, context: { userId, supabase: { rpc } } }),
    ).toMatchObject({ ok: false });
    expect(st.executar).not.toHaveBeenCalled();
  },
);
it("dono sem papel admin ativo também é recusado", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: false });
  expect(
    await chamar({
      data: { acao: "entrar" },
      context: { userId: "dono-falso", supabase: { rpc } },
    }),
  ).toMatchObject({ ok: false });
  expect(st.executar).not.toHaveBeenCalled();
});
it("dono admin usa a origem validada e lógica protegida", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: true });
  await chamar({ data: { acao: "entrar" }, context: { userId: "dono-falso", supabase: { rpc } } });
  expect(rpc).toHaveBeenCalledWith("eh_admin");
  expect(st.executar).toHaveBeenCalledWith({ acao: "entrar" }, st.url, "http://127.0.0.1:8080");
});
it("sem dono definido falha fechado", async () => {
  vi.stubEnv("JANETE_CHATGPT_OWNER_ID", "");
  expect(
    await chamar({
      data: { acao: "ativar" },
      context: { userId: "dono-falso", supabase: { rpc: vi.fn() } },
    }),
  ).toMatchObject({ ok: false });
  expect(st.executar).not.toHaveBeenCalled();
});
