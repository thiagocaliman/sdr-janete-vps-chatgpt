import { useEffect, useState } from "react";
import { lerSaudeChatGPT } from "./saude.functions";
import { CONSULTANDO_PLANO, type SaudePlano } from "./saude";
const EVENTO = "janete:plano-chatgpt-alterado";
export function avisarMudancaPlano() {
  window.dispatchEvent(new Event(EVENTO));
}
export function useSaudeChatGPT(habilitado: boolean): SaudePlano | undefined {
  const [estado, setEstado] = useState<SaudePlano>(CONSULTANDO_PLANO);
  useEffect(() => {
    if (!habilitado) return;
    let vivo = true;
    let sequencia = 0;
    async function atualizar() {
      const atual = ++sequencia;
      try {
        const r = await lerSaudeChatGPT();
        if (vivo && atual === sequencia) setEstado(r);
      } catch {
        if (vivo && atual === sequencia)
          setEstado((v) => ({
            ...v,
            selecionado: true,
            ok: false,
            situacao: "sem_leitura",
            mensagem: "Não foi possível verificar o provedor de texto. Tente atualizar a conexão.",
          }));
      }
    }
    void atualizar();
    const refazer = () => {
      void atualizar();
    };
    const timer = setInterval(refazer, 30000);
    window.addEventListener(EVENTO, refazer);
    window.addEventListener("focus", refazer);
    return () => {
      vivo = false;
      clearInterval(timer);
      window.removeEventListener(EVENTO, refazer);
      window.removeEventListener("focus", refazer);
    };
  }, [habilitado]);
  return habilitado ? estado : undefined;
}
