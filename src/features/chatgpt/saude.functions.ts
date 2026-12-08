import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
// A equipe lê somente saúde/modelo, nunca e-mail, IDs de conta ou tokens do dono.
export const lerSaudeChatGPT = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const membro = await context.supabase.rpc("eh_membro");
    if (membro.error || membro.data !== true) throw new Error("Acesso restrito à equipe.");
    const { saudePlanoServidor } = await import("./saude.server");
    return saudePlanoServidor();
  });
