import { useEffect, useState } from "react";
import { Botao } from "@/components/base";
import { configurarChatGPT } from "./configuracao.functions";
import type { EstadoPublico } from "./estado";
import { abrirAutorizacao, abrirEmOutraAba, ehLocal } from "./navegacao";

export function CartaoPlanoChatGPT({
  aoSelecionar,
  onboarding = false,
}: {
  aoSelecionar: (v: boolean) => void;
  onboarding?: boolean;
}) {
  const [estado, setEstado] = useState<EstadoPublico | null>(null);
  const [conta, setConta] = useState("");
  const [modelo, setModelo] = useState("");
  const [modelos, setModelos] = useState<{ id: string; nome: string }[]>([]);
  const [aviso, setAviso] = useState<{ texto: string; tipo: "erro" | "status" } | null>(null);
  const [url, setUrl] = useState("");
  // Painel aberto pelo domínio (VPS): a autorização abre em outra aba e o dono cola o retorno.
  const [colar, setColar] = useState(false);
  const [endereco, setEndereco] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const contaEscolhida = estado?.contas.find((c) => c.id === conta);
  const reconectar =
    contaEscolhida?.situacao === "expirado" ||
    (estado?.situacao === "expirado" && (estado.conta ?? "") === conta);
  const podeRetomar =
    estado?.selecionado &&
    estado.situacao === "cota" &&
    conta &&
    estado.conta === conta &&
    estado.modelo;

  type Acao = "estado" | "entrar" | "colar" | "modelos" | "ativar" | "retomar" | "api" | "sair";
  async function executar(acao: Acao) {
    // Aberta já no clique, para o navegador não bloquear como pop-up; recebe o endereço depois.
    const aba =
      acao === "entrar" && typeof window !== "undefined" && !ehLocal(window.location.hostname)
        ? window.open("about:blank", "_blank")
        : null;
    const contaAlvo = acao === "retomar" ? estado?.conta : conta;
    const modeloAlvo = acao === "retomar" ? estado?.modelo : acao === "ativar" ? modelo : undefined;
    setOcupado(true);
    setAviso(null);
    try {
      const r = await configurarChatGPT({
        data: {
          acao,
          ...(contaAlvo ? { conta: contaAlvo } : {}),
          ...(modeloAlvo ? { modelo: modeloAlvo } : {}),
          ...(acao === "colar" ? { endereco: endereco.trim() } : {}),
          ...(acao === "entrar"
            ? {
                ...(onboarding ? { onboarding: true } : {}),
                consentir:
                  contaEscolhida?.situacao === "sem_permissao" || estado?.situacao === "recusado",
              }
            : {}),
        },
      });
      if (!r.ok) {
        aba?.close();
        setAviso({ texto: r.mensagem, tipo: "erro" });
        return;
      }
      setEstado(r.estado);
      aoSelecionar(r.estado.selecionado);
      if (acao === "estado" || acao === "sair" || acao === "colar") {
        setConta(r.estado.conta ?? "");
        setModelo(r.estado.modelo ?? "");
        setModelos([]);
      }
      if (acao === "colar") {
        setColar(false);
        setEndereco("");
        setUrl("");
        setAviso({ texto: "Conta conectada. Agora busque os modelos da conta.", tipo: "status" });
      }
      if ("modelos" in r && r.modelos) setModelos(r.modelos);
      if ("url" in r && r.url) {
        setUrl(r.url);
        if ("colar" in r && r.colar) {
          setColar(true);
          setEndereco("");
          if (aba) abrirEmOutraAba(aba, r.url);
        } else {
          aba?.close();
          abrirAutorizacao(r.url);
        }
      } else aba?.close();
      if ("aviso" in r && r.aviso && r.aviso !== r.estado.mensagem)
        setAviso({ texto: r.aviso, tipo: "status" });
    } catch {
      aba?.close();
      setAviso({
        texto:
          acao === "retomar"
            ? "Não foi possível confirmar a nova tentativa. Atualize a conexão e tente novamente."
            : "Não foi possível consultar a conexão ChatGPT.",
        tipo: "erro",
      });
    } finally {
      setOcupado(false);
    }
  }
  useEffect(() => {
    let presente = true;
    configurarChatGPT({ data: { acao: "estado" } })
      .then((r) => {
        if (!presente) return;
        if (!r.ok) {
          setAviso({ texto: r.mensagem, tipo: "status" });
          return;
        }
        setEstado(r.estado);
        setConta(r.estado.conta ?? "");
        setModelo(r.estado.modelo ?? "");
        aoSelecionar(r.estado.selecionado);
      })
      .catch(() => {
        if (presente) {
          setAviso({ texto: "Não foi possível consultar a conexão ChatGPT.", tipo: "status" });
        }
      });
    return () => {
      presente = false;
    };
  }, [aoSelecionar]);
  return (
    <section
      aria-label="Plano ChatGPT experimental"
      style={{
        padding: "1rem",
        border: "1px solid currentColor",
        borderRadius: 12,
        marginBlock: "1rem",
      }}
    >
      <h3>
        Usar meu plano ChatGPT <small>— experimental</small>
      </h3>
      <p>
        O dono autoriza sua própria conta. Os clientes do WhatsApp não fazem login. Esta opção cobre
        o texto; escuta e voz continuam nas integrações atuais.
      </p>
      <div aria-live="polite">
        {estado ? <p>{estado.mensagem}</p> : (!aviso || ocupado) && <p>Consultando conexão…</p>}
        {aviso?.tipo === "status" && <p>{aviso.texto}</p>}
      </div>
      {aviso?.tipo === "erro" && <p role="alert">{aviso.texto}</p>}
      <label>
        Conta ChatGPT{" "}
        <select
          aria-label="Conta ChatGPT"
          disabled={ocupado}
          value={conta}
          onChange={(e) => {
            setConta(e.target.value);
            setModelos([]);
            setModelo("");
            setUrl("");
          }}
        >
          <option value="">Nova conta</option>
          {estado?.contas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.rotulo}
            </option>
          ))}
        </select>
      </label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBlock: 12 }}>
        <Botao disabled={ocupado} onClick={() => void executar("entrar")}>
          {reconectar ? "Reconectar conta ChatGPT" : "Continue with ChatGPT"}
        </Botao>
        <Botao
          variante="contorno"
          disabled={ocupado}
          onClick={() => {
            setUrl("");
            void executar("estado");
          }}
        >
          Atualizar conexão
        </Botao>
        {conta && (
          <Botao variante="contorno" disabled={ocupado} onClick={() => void executar("modelos")}>
            Buscar modelos da conta
          </Botao>
        )}
      </div>
      {url && !colar && (
        <p>
          <a href={url} rel="noreferrer">
            Abrir autorização no ChatGPT
          </a>{" "}
          — depois, volte e atualize a conexão. O link expira em cinco minutos.
        </p>
      )}
      {url && colar && (
        <div>
          <p>
            1.{" "}
            <a href={url} target="_blank" rel="noreferrer">
              Abrir autorização no ChatGPT
            </a>{" "}
            (abre em outra aba) e autorize com a sua conta.
          </p>
          <p>
            2. No fim, o navegador mostra uma página de erro, como “Não é possível acessar esse
            site”. Isso é esperado. Copie o endereço inteiro da barra do navegador dessa página. Ele
            começa com <code>http://127.0.0.1:1456/auth/callback</code>.
          </p>
          <p>3. Cole aqui e conclua. Faça isso em até cinco minutos.</p>
          <label>
            Endereço copiado{" "}
            <input
              aria-label="Endereço de retorno da autorização"
              value={endereco}
              disabled={ocupado}
              autoComplete="off"
              spellCheck={false}
              placeholder="http://127.0.0.1:1456/auth/callback?code=..."
              onChange={(e) => setEndereco(e.target.value)}
              style={{ width: "100%" }}
            />
          </label>
          <div style={{ marginBlock: 8 }}>
            <Botao disabled={ocupado || !endereco.trim()} onClick={() => void executar("colar")}>
              Concluir conexão
            </Botao>
          </div>
        </div>
      )}
      {modelos.length > 0 && (
        <label>
          Modelo do plano{" "}
          <select
            aria-label="Modelo do plano"
            value={modelo}
            disabled={ocupado}
            onChange={(e) => setModelo(e.target.value)}
          >
            <option value="">Escolha um modelo</option>
            {modelos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBlock: 12 }}>
        <Botao
          disabled={ocupado || !conta || !modelo || !modelos.some((m) => m.id === modelo)}
          onClick={() => void executar("ativar")}
        >
          Usar este plano e modelo
        </Botao>
        {podeRetomar && (
          <Botao disabled={ocupado} onClick={() => void executar("retomar")}>
            Liberar nova tentativa
          </Botao>
        )}
        {conta && (
          <Botao variante="contorno" disabled={ocupado} onClick={() => void executar("sair")}>
            Desconectar conta
          </Botao>
        )}
        {estado?.selecionado && (
          <Botao variante="contorno" disabled={ocupado} onClick={() => void executar("api")}>
            {onboarding ? "Usar chave de API (paga)" : "Usar a chave de API configurada (paga)"}
          </Botao>
        )}
      </div>
      <p>Sem plano disponível, a conversa passa para a equipe. Desconectar não ativa a API paga.</p>
      <p>
        <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer">
          Ver limites e acesso no ChatGPT
        </a>
        . O uso do plano não é registrado como cobrança por token de API. Confira também a permissão
        de usar créditos nas configurações do ChatGPT.
      </p>
    </section>
  );
}
