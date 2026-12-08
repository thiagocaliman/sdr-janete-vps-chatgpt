import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import { lerPlanoOnboarding } from "@/features/chatgpt/planoOnboarding.functions";
import type { PlanoOnboarding } from "./plano";

interface LeituraPlano {
  dados?: PlanoOnboarding;
  erro: boolean;
}

export const ContextoPlanoOnboarding = createContext<
  (LeituraPlano & { atualizar: () => Promise<PlanoOnboarding | undefined> }) | null
>(null);

export function usePlanoOnboarding() {
  return useContext(ContextoPlanoOnboarding);
}

export function useLeituraPlanoOnboarding() {
  const [leitura, definirLeitura] = useState<LeituraPlano>({ erro: false });
  const leituraAtual = useRef(0);
  const atualizar = useCallback(async () => {
    const pedido = ++leituraAtual.current;
    try {
      const dados = await lerPlanoOnboarding();
      if (pedido !== leituraAtual.current) return undefined;
      definirLeitura({ dados, erro: false });
      return dados;
    } catch {
      if (pedido === leituraAtual.current) definirLeitura({ erro: true });
      return undefined;
    }
  }, []);

  useEffect(() => {
    const consultar = () => void atualizar();
    consultar();
    window.addEventListener("focus", consultar);
    return () => {
      leituraAtual.current += 1;
      window.removeEventListener("focus", consultar);
    };
  }, [atualizar]);

  return { ...leitura, atualizar };
}
