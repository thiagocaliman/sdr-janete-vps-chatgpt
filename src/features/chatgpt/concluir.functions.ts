import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// A escolha de cobrança e o usuário nunca vêm de parâmetros do navegador.
export const concluirOnboardingVerificado = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const recusar = (message: string) => ({ data: null, error: { code: "P0001", message } });
    const admin = await context.supabase.rpc("eh_admin");
    if (admin.error || admin.data !== true) return recusar("sem_acesso");
    const { saudePlanoServidor } = await import("./saude.server");
    const plano = await saudePlanoServidor();
    if (plano.selecionado) {
      if (context.userId !== process.env["JANETE_CHATGPT_OWNER_ID"]) return recusar("sem_acesso");
      if (!plano.ok) return recusar("sem_permissao");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("concluir_onboarding_verificado", {
      p_usuario: context.userId,
      p_plano: plano.selecionado,
    });
    if (error || !data) {
      const motivo = error?.message ?? "";
      return recusar(
        ["sem_acesso", "sem_conexao_ativa", "sem_permissao"].includes(motivo) ? motivo : "falha",
      );
    }
    return { data, error: null };
  });
