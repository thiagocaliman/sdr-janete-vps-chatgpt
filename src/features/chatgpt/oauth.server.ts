import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer, type Server } from "node:http";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { alterarCofre, lerCofre, limparTokens, type Registro } from "./cofre.server";
import { ErroChatGPT, exigirResposta } from "./erros.server";
import { resumirSaudePlano } from "./saude.server";
import { MENSAGENS, type EstadoPublico } from "./estado";

export const AUTH = "https://auth.openai.com";
export const RESOURCE = "https://api.openai.com/v1";
export const SCOPES =
  "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const JWKS = createRemoteJWKSet(new URL(`${AUTH}/.well-known/jwks.json`));
export type Pendente = {
  state: string;
  nonce: string;
  verifier: string;
  redirect: string;
  conta?: Registro;
  expiresAt: number;
};
export function prepararAutorizacao(
  hostId: string,
  redirect: string,
  conta?: Registro,
  consentir = false,
) {
  const p: Pendente = {
    state: randomBytes(32).toString("base64url"),
    nonce: randomBytes(32).toString("base64url"),
    verifier: randomBytes(32).toString("base64url"),
    redirect,
    expiresAt: Date.now() + 300_000,
    ...(conta ? { conta } : {}),
  };
  const q = new URLSearchParams({
    client_id: conta?.clientId ?? "dynamic_agent_client",
    ext_agent_host_id: hostId,
    response_type: "code",
    redirect_uri: redirect,
    scope: SCOPES,
    resource: RESOURCE,
    state: p.state,
    nonce: p.nonce,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(p.verifier).digest("base64url"),
  });
  if (!conta) q.set("agent_name_hint", "AI PRO Janete");
  if (consentir) q.set("prompt", "consent");
  return { pendente: p, url: `${AUTH}/api/accounts/authorize?${q}` };
}
function mesmo(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export async function validarIdentidade(
  token: string,
  clientId: string,
  nonce?: string,
  keys: JWTVerifyGetKey = JWKS,
) {
  const { payload } = await jwtVerify(token, keys, {
    issuer: AUTH,
    audience: clientId,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "iat", "sub", ...(nonce ? ["nonce"] : [])],
  });
  if (!payload.sub || (nonce && payload["nonce"] !== nonce)) throw new ErroChatGPT("protocolo");
  return {
    subject: payload.sub,
    email: typeof payload["email"] === "string" ? payload["email"] : "Conta ChatGPT",
  };
}
type Tokens = {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  token_type: string;
  scope?: string;
  expires_in: number;
  earliest_refresh_at?: number;
};
async function trocar(params: Record<string, string>, fetcher: typeof fetch): Promise<Tokens> {
  const r = await fetcher(`${AUTH}/api/accounts/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, resource: RESOURCE }),
    signal: AbortSignal.timeout(12_000),
  });
  await exigirResposta(r);
  const t = (await r.json()) as Tokens;
  if (
    !t.access_token ||
    (params["grant_type"] === "refresh_token" && !t.refresh_token) ||
    t.token_type?.toLowerCase() !== "bearer" ||
    !Number.isFinite(t.expires_in) ||
    t.expires_in <= 0
  )
    throw new ErroChatGPT("protocolo");
  return t;
}
function aplicar(r: Registro, t: Tokens) {
  r.accessToken = t.access_token;
  if (t.refresh_token) r.refreshToken = t.refresh_token;
  if (t.id_token) r.idToken = t.id_token;
  if (t.scope !== undefined) r.scopes = t.scope.split(/\s+/).filter(Boolean);
  r.expiresAt = Date.now() + t.expires_in * 1000;
  if (t.earliest_refresh_at) r.earliestRefreshAt = t.earliest_refresh_at * 1000;
  else delete r.earliestRefreshAt;
  r.situacao =
    r.scopes.includes("chatgpt.tokens.use.direct") && r.scopes.includes("resource.invoke")
      ? "autorizado"
      : "sem_permissao";
}
export async function completarAutorizacao(
  p: Pendente,
  q: URLSearchParams,
  fetcher = fetch,
  keys: JWTVerifyGetKey = JWKS,
): Promise<Registro> {
  if (Date.now() > p.expiresAt || !mesmo(q.get("state") ?? "", p.state))
    throw new ErroChatGPT("protocolo");
  if (q.get("error"))
    throw new ErroChatGPT(q.get("error") === "access_denied" ? "recusado" : "protocolo");
  const clientId = q.get("client_id") ?? p.conta?.clientId;
  if (
    !clientId ||
    clientId === "dynamic_agent_client" ||
    (p.conta && clientId !== p.conta.clientId) ||
    !q.get("code")
  )
    throw new ErroChatGPT("protocolo");
  const t = await trocar(
    {
      grant_type: "authorization_code",
      client_id: clientId,
      code: q.get("code")!,
      code_verifier: p.verifier,
      redirect_uri: p.redirect,
    },
    fetcher,
  );
  if (!t.id_token || t.scope === undefined) throw new ErroChatGPT("protocolo");
  const id = await validarIdentidade(t.id_token, clientId, p.nonce, keys);
  if (p.conta && id.subject !== p.conta.subject) throw new ErroChatGPT("protocolo");
  const r: Registro = {
    id: p.conta?.id ?? randomUUID(),
    ...id,
    clientId,
    scopes: [],
    expiresAt: 0,
    situacao: "autorizado",
  };
  aplicar(r, t);
  return r;
}
async function guardarRegistro(registro: Registro, tentativa: number) {
  if (tentativa !== geracao) throw new ErroChatGPT("recusado");
  await alterarCofre((v) => {
    if (tentativa !== geracao) throw new ErroChatGPT("recusado");
    const existente = v.registros.find(
      (r) => r.clientId === registro.clientId && r.subject === registro.subject,
    );
    if (existente) registro.id = existente.id;
    v.registros = [...v.registros.filter((r) => r.id !== registro.id), registro];
    if (v.conta !== registro.id) v.modelo = null;
    v.conta = registro.id;
    v.situacao = registro.situacao;
  });
}
// Login com a Janete numa VPS: o navegador do dono não alcança o loopback do servidor. A
// autorização volta para um endereço loopback fixo, que o navegador não consegue abrir; o dono
// cola esse endereço no painel e o servidor troca o código com o mesmo PKCE, state e nonce.
export const PORTA_COLAR = 1456;
export const REDIRECT_COLAR = `http://127.0.0.1:${PORTA_COLAR}/auth/callback`;
let remoto: { pendente: Pendente; tentativa: number; contaId: string | undefined } | undefined;
export async function iniciarLoginRemoto(contaId?: string, consentir = false) {
  const tentativa = ++geracao;
  cancelarPendente?.();
  const { hostId, conta } = await alterarCofre((v) => ({
    hostId: v.hostId,
    conta: v.registros.find((r) => r.id === contaId),
  }));
  if (contaId && !conta) throw new ErroChatGPT("protocolo");
  const result = prepararAutorizacao(hostId, REDIRECT_COLAR, conta, consentir);
  remoto = { pendente: result.pendente, tentativa, contaId };
  return result.url;
}
export async function concluirLoginColado(endereco: string, fetcher = fetch, keys = JWKS) {
  const atual = remoto;
  let url: URL;
  try {
    url = new URL(endereco.trim());
  } catch {
    throw new ErroChatGPT("colado");
  }
  if (
    url.origin !== new URL(REDIRECT_COLAR).origin ||
    url.pathname !== "/auth/callback" ||
    !url.searchParams.get("state")
  )
    throw new ErroChatGPT("colado");
  if (!atual || !mesmo(url.searchParams.get("state")!, atual.pendente.state))
    throw new ErroChatGPT("colado_expirado");
  // Uso único: um endereço colado duas vezes não troca o código de novo.
  remoto = undefined;
  try {
    const registro = await completarAutorizacao(atual.pendente, url.searchParams, fetcher, keys);
    await guardarRegistro(registro, atual.tentativa);
  } catch (e) {
    const situacao = e instanceof ErroChatGPT ? e.situacao : "protocolo";
    await alterarCofre((v) => {
      if (!v.selecionado) v.situacao = situacao;
    }).catch(() => {});
    throw e;
  }
}
let listener: Server | undefined;
let iniciando = false;
let loginPendente:
  | { url: string; contaId: string | undefined; consentir: boolean; retorno: string | undefined }
  | undefined;
let geracao = 0;
let cancelarPendente: (() => void) | undefined;
export async function iniciarLogin(contaId?: string, consentir = false, retorno?: string) {
  if (
    listener &&
    loginPendente &&
    loginPendente.contaId === contaId &&
    loginPendente.retorno === retorno &&
    loginPendente.consentir === consentir
  )
    return loginPendente.url;
  if (listener || iniciando) throw new ErroChatGPT("indisponivel");
  iniciando = true;
  try {
    const tentativa = ++geracao;
    const { hostId, conta } = await alterarCofre((v) => ({
      hostId: v.hostId,
      conta: v.registros.find((r) => r.id === contaId),
    }));
    if (contaId && !conta) throw new ErroChatGPT("protocolo");
    let pendente: Pendente;
    let usado = false;
    let timer: ReturnType<typeof setTimeout>;
    const server = createServer(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (
        !pendente ||
        req.method !== "GET" ||
        url.pathname !== "/auth/callback" ||
        req.headers.host !== new URL(pendente.redirect).host ||
        usado ||
        !mesmo(url.searchParams.get("state") ?? "", pendente.state)
      ) {
        res.writeHead(400).end("Retorno inválido.");
        return;
      }
      usado = true;
      loginPendente = undefined;
      clearTimeout(timer);
      try {
        const registro = await completarAutorizacao(pendente, url.searchParams);
        await guardarRegistro(registro, tentativa);
        if (retorno) res.writeHead(303, { Location: retorno }).end();
        else res.end("Autorização recebida. Volte ao Cérebro da Janete e atualize a conexão.");
      } catch (e) {
        const situacao = e instanceof ErroChatGPT ? e.situacao : "protocolo";
        await alterarCofre((v) => {
          if (!v.selecionado) v.situacao = situacao;
        }).catch(() => {});
        if (retorno) res.writeHead(303, { Location: retorno }).end();
        else res.writeHead(400).end(MENSAGENS[situacao]);
      } finally {
        server.close();
        listener = undefined;
        loginPendente = undefined;
      }
    });
    listener = server;
    try {
      await new Promise<void>((ok, fail) => {
        server.once("error", fail);
        server.listen(0, "127.0.0.1", ok);
      });
      const address = server.address();
      if (!address || typeof address === "string") throw new ErroChatGPT("local");
      const result = prepararAutorizacao(
        hostId,
        `http://127.0.0.1:${address.port}/auth/callback`,
        conta,
        consentir,
      );
      pendente = result.pendente;
      timer = setTimeout(() => {
        server.close();
        listener = undefined;
        loginPendente = undefined;
      }, 300_000);
      timer.unref();
      cancelarPendente = () => {
        usado = true;
        clearTimeout(timer);
        server.close();
        listener = undefined;
        loginPendente = undefined;
      };
      loginPendente = { url: result.url, contaId, consentir, retorno };
      return result.url;
    } catch {
      server.close();
      listener = undefined;
      throw new ErroChatGPT("local");
    }
  } finally {
    iniciando = false;
  }
}
export async function credencial(contaId: string, fetcher = fetch): Promise<string> {
  // O erro é lançado depois de persistir o estado terminal, sem perder limpeza de tokens.
  const result = await alterarCofre(async (v) => {
    const r = v.registros.find((r) => r.id === contaId);
    if (!r?.accessToken) return new ErroChatGPT("expirado");
    if (!r.scopes.includes("chatgpt.tokens.use.direct") || !r.scopes.includes("resource.invoke"))
      return new ErroChatGPT("sem_permissao");
    if (
      r.expiresAt <= Date.now() + 60_000 &&
      (!r.earliestRefreshAt || r.earliestRefreshAt <= Date.now())
    ) {
      if (!r.refreshToken) {
        limparTokens(r);
        return new ErroChatGPT("expirado");
      }
      try {
        const t = await trocar(
          { grant_type: "refresh_token", client_id: r.clientId, refresh_token: r.refreshToken },
          fetcher,
        );
        if (t.id_token) {
          const id = await validarIdentidade(t.id_token, r.clientId);
          if (id.subject !== r.subject) throw new ErroChatGPT("expirado");
        }
        aplicar(r, t);
      } catch (e) {
        const error = e instanceof ErroChatGPT ? e : new ErroChatGPT("indisponivel");
        if (error.situacao === "expirado") limparTokens(r);
        return error;
      }
    }
    if (r.expiresAt <= Date.now()) return new ErroChatGPT("expirado");
    if (!r.scopes.includes("chatgpt.tokens.use.direct") || !r.scopes.includes("resource.invoke"))
      return new ErroChatGPT("sem_permissao");
    return r.accessToken!;
  });
  if (result instanceof ErroChatGPT) throw result;
  return result;
}
export async function estadoPublico(): Promise<EstadoPublico> {
  const v = await lerCofre();
  const saude = resumirSaudePlano(v, false);
  return {
    selecionado: v.selecionado,
    conta: v.conta,
    modelo: v.modelo,
    situacao: saude.situacao,
    mensagem: saude.mensagem,
    contas: v.registros.map((r) => ({
      id: r.id,
      rotulo: `${r.email} · ${r.id.slice(0, 8)}`,
      situacao: r.situacao,
    })),
  };
}
export async function registrarSucesso(contaId: string, modelo: string) {
  await alterarCofre((v) => {
    const r = v.registros.find((x) => x.id === contaId);
    if (
      v.selecionado &&
      v.conta === contaId &&
      v.modelo === modelo &&
      r?.accessToken &&
      r.scopes.includes("chatgpt.tokens.use.direct") &&
      r.scopes.includes("resource.invoke") &&
      ["ativo", "retomando", "autorizado", "indisponivel", "protocolo"].includes(v.situacao)
    ) {
      v.situacao = "ativo";
      delete v.diagnostico;
    }
  });
}
export async function registrarFalha(e: unknown, contaId?: string) {
  const err = e instanceof ErroChatGPT ? e : new ErroChatGPT("indisponivel");
  await alterarCofre((v) => {
    if (contaId && v.conta !== contaId) return;
    v.situacao = err.situacao;
    v.diagnostico = JSON.parse(
      JSON.stringify({
        status: err.status,
        codigo: err.codigo,
        requestId: err.requestId,
        formato: err.formato,
        parametro: err.parametro,
      }),
    );
  });
}
export async function desconectar(contaId: string, fetcher = fetch) {
  geracao++;
  cancelarPendente?.();
  cancelarPendente = undefined;
  return alterarCofre(async (v) => {
    const r = v.registros.find((x) => x.id === contaId);
    if (!r) throw new ErroChatGPT("desconectado");
    let revogado = !r.refreshToken;
    if (r.refreshToken) {
      try {
        const discovery = await fetcher(`${AUTH}/.well-known/openid-configuration`, {
          signal: AbortSignal.timeout(5_000),
        });
        await exigirResposta(discovery);
        const endpoint = (await discovery.json()).revocation_endpoint as string;
        if (new URL(endpoint).origin !== AUTH) throw new Error();
        for (let attempt = 0; attempt < 2; attempt++) {
          const res = await fetcher(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              token: r.refreshToken,
              token_type_hint: "refresh_token",
              client_id: r.clientId,
            }),
            signal: AbortSignal.timeout(5_000),
          });
          if (res.status === 200) {
            revogado = true;
            break;
          }
          if (res.status < 500) break;
          await new Promise((ok) => setTimeout(ok, 250));
        }
      } catch {
        /* Informar revogação não confirmada, limpar localmente. */
      }
    }
    limparTokens(r);
    if (v.conta === r.id) v.situacao = "desconectado";
    // Mantém selecionado: sair nunca liga API paga implicitamente.
    return revogado;
  });
}
export async function listarModelosChatGPT(contaId: string, fetcher = fetch) {
  const access = await credencial(contaId, fetcher);
  const r = await fetcher(`${RESOURCE}/models`, {
    headers: { Authorization: `Bearer ${access}` },
    signal: AbortSignal.timeout(12_000),
  });
  await exigirResposta(r);
  const b = (await r.json()) as {
    models?: { slug: string; display_name: string; visibility: string }[];
  };
  if (!Array.isArray(b.models)) throw new ErroChatGPT("protocolo");
  return b.models
    .filter(
      (m) =>
        m.visibility === "list" && typeof m.slug === "string" && typeof m.display_name === "string",
    )
    .map((m) => ({ id: m.slug, nome: m.display_name }));
}
