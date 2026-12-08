import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const lerPlanoOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await context.supabase.rpc("eh_admin");
    if (admin.error || admin.data !== true) throw new Error("Acesso restrito à administração.");
    const { saudePlanoServidor } = await import("@/features/chatgpt/saude.server");
    return {
      dono: process.env["JANETE_CHATGPT_OWNER_ID"] === context.userId,
      saude: await saudePlanoServidor(),
    };
  });
