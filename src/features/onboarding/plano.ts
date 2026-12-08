import type { SaudePlano } from "@/features/chatgpt/saude";

export interface PlanoOnboarding {
  dono: boolean;
  saude: SaudePlano;
}

export function modeloPlanoNoOnboarding(plano: PlanoOnboarding | undefined): string | null {
  return plano?.dono && plano.saude.selecionado && plano.saude.ok ? plano.saude.modelo : null;
}
