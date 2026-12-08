// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { lerPlanoOnboarding } from "./planoOnboarding.functions";

const { lerSaude } = vi.hoisted(() => ({ lerSaude: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = { middleware: () => builder, handler: (fn: unknown) => fn };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/features/chatgpt/saude.server", () => ({ saudePlanoServidor: lerSaude }));

const dono = "admin-dono-ficticio";
const chamar = lerPlanoOnboarding as unknown as (entrada: {
  context: { userId: string; supabase: { rpc: ReturnType<typeof vi.fn> } };
}) => Promise<unknown>;

beforeEach(() => {
  vi.stubEnv("JANETE_CHATGPT_OWNER_ID", dono);
  lerSaude.mockReset();
});

afterEach(() => vi.unstubAllEnvs());

it.each([false, null])("recusa status do plano a quem não é admin ativo (%s)", async (data) => {
  const rpc = vi.fn().mockResolvedValue({ data, error: null });
  await expect(chamar({ context: { userId: dono, supabase: { rpc } } })).rejects.toThrow(
    "administração",
  );
  expect(rpc).toHaveBeenCalledWith("eh_admin");
  expect(lerSaude).not.toHaveBeenCalled();
});

it.each([dono, "outro-admin-ficticio"])(
  "informa a admins somente a permissão e a saúde (%s)",
  async (userId) => {
    const saude = { selecionado: true, ok: true, modelo: "modelo-falso" };
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    lerSaude.mockResolvedValue(saude);
    expect(await chamar({ context: { userId, supabase: { rpc } } })).toEqual({
      dono: userId === dono,
      saude,
    });
  },
);
