import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MENSAGENS } from "./estado";

const entrada = z.object({
  acao: z.enum(["estado", "entrar", "colar", "modelos", "ativar", "retomar", "api", "sair"]),
  conta: z.string().uuid().optional(),
  endereco: z.string().min(1).max(8000).optional(),
  modelo: z.string().min(1).max(160).optional(),
  onboarding: z.boolean().optional(),
  consentir: z.boolean().optional(),
});
export const configurarChatGPT = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: z.infer<typeof entrada>) => entrada.parse(data))
  .handler(async ({ data, context }) => {
    const { executarConfiguracao } = await import("./configuracao.server");
    const dono = process.env["JANETE_CHATGPT_OWNER_ID"];
    if (!dono || dono !== context.userId)
      return { ok: false as const, mensagem: MENSAGENS.sem_acesso };
    const admin = await context.supabase.rpc("eh_admin");
    if (admin.error || admin.data !== true)
      return { ok: false as const, mensagem: MENSAGENS.sem_acesso };
    return executarConfiguracao(data, getRequest().url, getRequest().headers.get("origin"));
  });
