import { Botao, cx } from "@/components/base";

import type { EscolhasConexao } from "../estado";
import { IC, Icone, PROVS, s } from "../lista";

export function ResumoWhatsApp({
  conexao,
  voltar,
}: {
  conexao: EscolhasConexao;
  voltar: () => void;
}) {
  const gateway = conexao.rotulo ? conexao.gateway : null;
  return (
    <div className={s.linhaResumo}>
      <span className={cx(s.feitoGlifo, gateway && s.ok)} aria-hidden="true">
        <Icone d={gateway ? IC.ok : IC.pendente} tamanho="p" />
      </span>
      <span className={s.linhaTexto}>
        <span className={s.meta}>WhatsApp</span>
        <span className={s.resumoNome}>
          {gateway ? `Conectado via ${PROVS[gateway].curto}` : "Ainda não conectado"}
        </span>
      </span>
      <Botao variante="discreto" className={s.btnC} onClick={voltar}>
        {gateway ? "Alterar" : "Conectar"}
      </Botao>
    </div>
  );
}
