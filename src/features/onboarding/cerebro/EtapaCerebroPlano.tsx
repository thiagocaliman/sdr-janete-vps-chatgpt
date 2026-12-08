import { useCallback, useEffect, useRef, useState } from "react";

import { Botao } from "@/components/base";
import { CartaoPlanoChatGPT } from "@/features/chatgpt/CartaoPlanoChatGPT";
import { useDadosOnboarding } from "@/features/plataforma/dados/onboarding";

import type { PropsEtapa } from "../Onboarding";
import { ESTADO_INICIAL, useOnboarding } from "../estado";
import { AvisoErro, CartaoLista, IC, Icone, Linha, LogoTile, s } from "../lista";
import { modeloPlanoNoOnboarding } from "../plano";
import { usePlanoOnboarding } from "../usePlanoOnboarding";
import { EtapaCerebroApi } from "./EtapaCerebro";
import { ResumoWhatsApp } from "./ResumoWhatsApp";

export function EtapaCerebro(props: PropsEtapa) {
  const plano = usePlanoOnboarding();
  return plano ? <EtapaCerebroComPlano {...props} plano={plano} /> : <EtapaCerebroApi {...props} />;
}

type LeituraPlano = NonNullable<ReturnType<typeof usePlanoOnboarding>>;

function EtapaCerebroComPlano({ avancar, voltar, plano }: PropsEtapa & { plano: LeituraPlano }) {
  const { estado, definirCerebro, escolherFormaDeResposta } = useOnboarding();
  const { gravado } = useDadosOnboarding();
  const [verificando, setVerificando] = useState(false);
  const [aviso, setAviso] = useState("");
  const { atualizar, dados } = plano;
  const selecionado = !!dados?.saude.selecionado;
  const dono = !!dados?.dono;
  const usaPlano = selecionado || (dono && estado.escolhaDeTexto === "chatgpt");
  const usaApi = !!dados && !selecionado && (!dono || estado.escolhaDeTexto === "api");
  const modelo = modeloPlanoNoOnboarding(dados);
  const whatsappPronto =
    !!gravado.dados?.conexao && !!estado.conexao.rotulo && !!estado.conexao.gateway;

  const aoAtualizarConexao = useCallback(() => {
    setAviso("");
    void atualizar();
  }, [atualizar]);

  const tela = usaApi ? "api" : usaPlano ? "plano" : "opcoes";
  const telaAnterior = useRef(tela);
  useEffect(() => {
    if (telaAnterior.current === tela) return;
    telaAnterior.current = tela;
    (document.getElementById("val-pri") ?? document.getElementById("lista-titulo"))?.focus();
  }, [tela]);

  const escolherApi = () => {
    setAviso("");
    const apiGravada = gravado.dados?.cerebro;
    if (apiGravada || estado.cerebro.provedor === "chatgpt") {
      definirCerebro(apiGravada ?? ESTADO_INICIAL.cerebro);
    }
    escolherFormaDeResposta("api");
  };

  const confirmarPlano = async () => {
    if (verificando || !modelo || !whatsappPronto) return;
    setVerificando(true);
    setAviso("");
    const atualizado = await atualizar();
    const modeloAtual = modeloPlanoNoOnboarding(atualizado);
    setVerificando(false);
    if (!modeloAtual) {
      setAviso(
        atualizado?.saude.mensagem ?? "Não foi possível verificar o plano. Tente novamente.",
      );
      return;
    }
    definirCerebro({ provedor: "chatgpt", modelo: modeloAtual, ultimos4: null });
    avancar();
  };

  if (usaApi) {
    return (
      <EtapaCerebroApi
        avancar={avancar}
        voltar={voltar}
        aoTrocarProvedor={dono ? () => escolherFormaDeResposta(undefined) : undefined}
      />
    );
  }

  return (
    <CartaoLista
      etapa="cerebro"
      topo={<p className={s.olho}>O cérebro da Janete</p>}
      titulo="Escolha o cérebro da Janete"
      subtitulo="O modelo de IA que ela usa para entender e responder. Dá para trocar depois."
      fase="form"
      validando={false}
      entrada={null}
      palco={null}
    >
      <ResumoWhatsApp conexao={estado.conexao} voltar={voltar} />
      {!dados ? (
        <div className={s.painel}>
          <AvisoErro
            titulo="Conexão não verificada"
            texto="Tente consultar o provedor de texto novamente."
          />
          <Botao variante="contorno" onClick={aoAtualizarConexao}>
            Tentar de novo
          </Botao>
        </div>
      ) : usaPlano && !dono ? (
        <div className={s.painel}>
          <AvisoErro
            titulo="Plano ChatGPT selecionado"
            texto="O dono da instalação precisa confirmar o plano ou escolher a chave de API."
          />
          <Botao variante="contorno" onClick={aoAtualizarConexao}>
            Atualizar conexão
          </Botao>
        </div>
      ) : usaPlano ? (
        <div className={s.painel}>
          <CartaoPlanoChatGPT onboarding aoSelecionar={aoAtualizarConexao} />
          {modelo && <p>Modelo selecionado · {modelo}</p>}
          {aviso && <p role="alert">{aviso}</p>}
          <div className={s.okAcoes}>
            <Botao
              disabled={!modelo || !whatsappPronto || verificando}
              onClick={() => void confirmarPlano()}
            >
              {verificando ? "Verificando plano…" : "Próximo"}
            </Botao>
            {!selecionado && (
              <Botao variante="discreto" onClick={() => escolherFormaDeResposta(undefined)}>
                Voltar às opções
              </Botao>
            )}
          </div>
        </div>
      ) : (
        <ul>
          <li>
            <Linha
              id="linha-plano-chatgpt"
              inicio={<LogoTile logo="/logos/openai.svg" alt="" />}
              nome="Usar meu plano ChatGPT"
              frase="Experimental · Autorize sua conta para responder em texto."
              aoEscolher={() => escolherFormaDeResposta("chatgpt")}
            />
          </li>
          <li>
            <Linha
              id="linha-chave-api"
              inicio={<Icone d={IC.cadeado} />}
              nome="Usar uma chave de API"
              frase="Escolha o provedor e configure uma chave para responder em texto."
              aoEscolher={escolherApi}
            />
          </li>
        </ul>
      )}
    </CartaoLista>
  );
}
