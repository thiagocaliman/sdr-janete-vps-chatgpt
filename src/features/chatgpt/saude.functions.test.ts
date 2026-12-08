// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
const ler = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const b = { middleware: () => b, handler: (fn: unknown) => fn };
    return b;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./saude.server", () => ({ saudePlanoServidor: ler }));
import { lerSaudeChatGPT } from "./saude.functions";
const chamar = lerSaudeChatGPT as unknown as (x: {
  context: { supabase: { rpc: ReturnType<typeof vi.fn> } };
}) => Promise<unknown>;
beforeEach(() => {
  ler.mockReset();
  ler.mockResolvedValue({ selecionado: true, ok: true, modelo: "teste" });
});
it.each([
  { data: false, error: null },
  { data: true, error: { message: "falha" } },
])("recusa acesso sem membro ativo: %j", async (resposta) => {
  await expect(
    chamar({ context: { supabase: { rpc: vi.fn().mockResolvedValue(resposta) } } }),
  ).rejects.toThrow();
  expect(ler).not.toHaveBeenCalled();
});
it("membro autenticado pode consultar saúde sem permissão de gerenciar a conta", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
  expect(await chamar({ context: { supabase: { rpc } } })).toMatchObject({ ok: true });
  expect(rpc).toHaveBeenCalledWith("eh_membro");
});
