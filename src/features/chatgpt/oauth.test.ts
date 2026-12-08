// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateKeyPair, SignJWT, createLocalJWKSet, exportJWK } from "jose";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { alterarCofre, lerCofre, importarRegistro, type Registro } from "./cofre.server";
import {
  AUTH,
  SCOPES,
  prepararAutorizacao,
  completarAutorizacao,
  validarIdentidade,
  credencial,
  desconectar,
  estadoPublico,
  listarModelosChatGPT,
  iniciarLogin,
  iniciarLoginRemoto,
  concluirLoginColado,
  REDIRECT_COLAR,
  registrarSucesso,
} from "./oauth.server";

const pair = await generateKeyPair("RS256");
const jwk = await exportJWK(pair.publicKey);
const keys = createLocalJWKSet({ keys: [{ ...jwk, kid: "teste" }] });
async function jwt(
  nonce: string,
  opts: { sub?: string; aud?: string; issuer?: string; exp?: number } = {},
) {
  return new SignJWT({ nonce, email: "dono@exemplo.invalid" })
    .setProtectedHeader({ alg: "RS256", kid: "teste" })
    .setSubject(opts.sub ?? "dono-falso")
    .setAudience(opts.aud ?? "client-falso")
    .setIssuer(opts.issuer ?? AUTH)
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? Math.floor(Date.now() / 1000) + 600)
    .sign(pair.privateKey);
}
let pasta: string;
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), "janete-oauth-test-"));
  vi.stubEnv("JANETE_CHATGPT_DIR", pasta);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(pasta, { recursive: true, force: true });
});
async function semear(overrides: Partial<Registro> = {}) {
  await alterarCofre((v) => {
    v.registros = [
      {
        id: "conta",
        clientId: "client-falso",
        subject: "dono-falso",
        email: "dono@exemplo.invalid",
        accessToken: "acesso-falso",
        refreshToken: "refresh-falso",
        idToken: "id-falso",
        scopes: SCOPES.split(" "),
        expiresAt: Date.now() + 3600_000,
        situacao: "autorizado",
        ...overrides,
      },
    ];
    v.conta = "conta";
    v.selecionado = true;
  });
}

describe("OAuth oficial simulado", () => {
  it("gera state, nonce e PKCE independentes, host persistente e scopes do plano", async () => {
    const host = await alterarCofre((v) => v.hostId);
    const a = prepararAutorizacao(host, "http://127.0.0.1:12345/auth/callback");
    const b = prepararAutorizacao(host, a.pendente.redirect);
    const q = new URL(a.url).searchParams;
    expect(q.get("client_id")).toBe("dynamic_agent_client");
    expect(q.get("resource")).toBe("https://api.openai.com/v1");
    expect(q.get("scope")).toBe(SCOPES);
    expect(q.get("code_challenge_method")).toBe("S256");
    expect(a.pendente.state).not.toBe(b.pendente.state);
    expect(a.pendente.nonce).not.toBe(b.pendente.nonce);
    expect((await lerCofre()).hostId).toBe(host);
  });
  it("troca código pelo client emitido e valida JWT assinado e scopes", async () => {
    const { pendente } = prepararAutorizacao(
      "urn:uuid:falso",
      "http://127.0.0.1:12345/auth/callback",
    );
    const f = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "access-simulado",
          refresh_token: "refresh-simulado",
          id_token: await jwt(pendente.nonce),
          token_type: "Bearer",
          expires_in: 3600,
          scope: SCOPES,
        }),
      ),
    );
    const r = await completarAutorizacao(
      pendente,
      new URLSearchParams({
        state: pendente.state,
        code: "codigo-falso",
        client_id: "client-falso",
      }),
      f,
      keys,
    );
    expect(r).toMatchObject({
      subject: "dono-falso",
      clientId: "client-falso",
      situacao: "autorizado",
    });
    const body = f.mock.calls[0]?.[1].body as URLSearchParams;
    expect(body.get("redirect_uri")).toBe(pendente.redirect);
    expect(body.get("code_verifier")).toBe(pendente.verifier);
    expect(body.get("client_id")).toBe("client-falso");
    expect(body.has("client_secret")).toBe(false);
  });
  it("consentimento negado e state inválido não trocam código", async () => {
    const { pendente } = prepararAutorizacao("host", "http://127.0.0.1:12345/auth/callback");
    const f = vi.fn();
    await expect(
      completarAutorizacao(
        pendente,
        new URLSearchParams({ state: pendente.state, error: "access_denied" }),
        f,
        keys,
      ),
    ).rejects.toMatchObject({ situacao: "recusado" });
    await expect(
      completarAutorizacao(pendente, new URLSearchParams({ state: "outro", code: "x" }), f, keys),
    ).rejects.toMatchObject({ situacao: "protocolo" });
    expect(f).not.toHaveBeenCalled();
  });
  it.each([{ aud: "outro" }, { issuer: "https://evil.invalid" }, { exp: 1 }])(
    "rejeita claims inválidas %j",
    async (opts) => {
      await expect(
        validarIdentidade(await jwt("nonce", opts), "client-falso", "nonce", keys),
      ).rejects.toThrow();
    },
  );
  it("rejeita nonce ou assinatura inválida", async () => {
    await expect(
      validarIdentidade(await jwt("outro"), "client-falso", "nonce", keys),
    ).rejects.toThrow();
    const other = await generateKeyPair("RS256");
    const wrong = createLocalJWKSet({
      keys: [{ ...(await exportJWK(other.publicKey)), kid: "teste" }],
    });
    await expect(
      validarIdentidade(await jwt("nonce"), "client-falso", "nonce", wrong),
    ).rejects.toThrow();
  });
  it("reauthorização reutiliza client/host e rejeita troca de conta ou client", async () => {
    await semear();
    const conta = (await lerCofre()).registros[0]!;
    const { pendente, url } = prepararAutorizacao(
      "host",
      "http://127.0.0.1:12345/auth/callback",
      conta,
    );
    expect(new URL(url).searchParams.get("client_id")).toBe(conta.clientId);
    expect(new URL(url).searchParams.has("agent_name_hint")).toBe(false);
    const f = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "a",
          refresh_token: "r",
          id_token: await jwt(pendente.nonce, { sub: "outra-pessoa" }),
          token_type: "Bearer",
          expires_in: 3600,
          scope: SCOPES,
        }),
      ),
    );
    await expect(
      completarAutorizacao(
        pendente,
        new URLSearchParams({ state: pendente.state, code: "x", client_id: "outro" }),
        f,
        keys,
      ),
    ).rejects.toThrow();
    expect(f).not.toHaveBeenCalled();
    await expect(
      completarAutorizacao(
        pendente,
        new URLSearchParams({ state: pendente.state, code: "x" }),
        f,
        keys,
      ),
    ).rejects.toThrow();
  });
  it("login válido sem scope do plano não permite inferência", async () => {
    const { pendente } = prepararAutorizacao("host", "http://127.0.0.1:12345/auth/callback");
    const f = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "a",

          id_token: await jwt(pendente.nonce),
          token_type: "Bearer",
          expires_in: 3600,
          scope: "openid profile email",
        }),
      ),
    );
    const r = await completarAutorizacao(
      pendente,
      new URLSearchParams({ state: pendente.state, code: "x", client_id: "client-falso" }),
      f,
      keys,
    );
    expect(r.situacao).toBe("sem_permissao");
    await semear({ scopes: r.scopes });
    await expect(credencial("conta", f)).rejects.toMatchObject({ situacao: "sem_permissao" });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("cifra tokens, usa permissões restritas e nunca os devolve ao painel", async () => {
    await semear();
    expect((await readFile(join(pasta, "cofre.enc"))).includes(Buffer.from("refresh-falso"))).toBe(
      false,
    );
    expect((await stat(join(pasta, "cofre.enc"))).mode & 0o777).toBe(0o600);
    expect((await stat(join(pasta, "chave"))).mode & 0o777).toBe(0o600);
    expect((await stat(pasta)).mode & 0o777).toBe(0o700);
    expect(JSON.stringify(await estadoPublico())).not.toMatch(
      /accessToken|refreshToken|idToken|client-falso/,
    );
  });
  it("cofre corrompido ou chave ausente falha fechado", async () => {
    await semear();
    await rm(join(pasta, "chave"));
    await expect(lerCofre()).rejects.toMatchObject({ situacao: "armazenamento" });
    await writeFile(join(pasta, "chave"), Buffer.alloc(32), { mode: 0o600 });
    await expect(lerCofre()).rejects.toMatchObject({ situacao: "armazenamento" });
  });
  it("renova uma única vez com concorrência e guarda o refresh substituto", async () => {
    await semear({ expiresAt: 1 });
    const f = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            access_token: "acesso-novo",
            refresh_token: "refresh-novo",
            token_type: "Bearer",
            expires_in: 3600,
          }),
        ),
    );
    expect(await Promise.all([credencial("conta", f), credencial("conta", f)])).toEqual([
      "acesso-novo",
      "acesso-novo",
    ]);
    expect(f).toHaveBeenCalledTimes(1);
    expect((await lerCofre()).registros[0]?.refreshToken).toBe("refresh-novo");
    expect((f.mock.calls[0]?.[1].body as URLSearchParams).has("scope")).toBe(false);
  });
  it.each(["invalid_grant", "refresh_token_reused", "refresh_token_expired"])(
    "refresh terminal %s apaga tokens sem ligar API paga",
    async (code) => {
      await semear({ expiresAt: 1 });
      const f = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ error: code }), { status: 400 }));
      await expect(credencial("conta", f)).rejects.toMatchObject({ situacao: "expirado" });
      const v = await lerCofre();
      expect(v.selecionado).toBe(true);
      expect(v.registros[0]?.accessToken).toBeUndefined();
      expect(v.registros[0]?.clientId).toBe("client-falso");
    },
  );
  it("falha transitória preserva credenciais", async () => {
    await semear({ expiresAt: 1 });
    await expect(
      credencial("conta", vi.fn().mockResolvedValue(new Response("{}", { status: 503 }))),
    ).rejects.toMatchObject({ situacao: "indisponivel" });
    expect((await lerCofre()).registros[0]?.refreshToken).toBe("refresh-falso");
  });
  it("sign out tenta revogar e preserva client/host e seleção de cobrança", async () => {
    await semear();
    const host = (await lerCofre()).hostId;
    const f = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ revocation_endpoint: `${AUTH}/api/accounts/oauth/revoke` })),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await desconectar("conta", f)).toBe(true);
    const v = await lerCofre();
    expect(v.selecionado).toBe(true);
    expect(v.hostId).toBe(host);
    expect(v.registros[0]?.clientId).toBe("client-falso");
    expect(v.registros[0]?.refreshToken).toBeUndefined();
  });
  it("revogação indisponível é sinalizada e tokens locais são apagados", async () => {
    await semear();
    expect(await desconectar("conta", vi.fn().mockRejectedValue(new Error("rede")))).toBe(false);
    expect((await lerCofre()).registros[0]?.accessToken).toBeUndefined();
  });
  it("usa catálogo da conta, sem modelos fixos ou fallback", async () => {
    await semear();
    const f = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          models: [
            { slug: "m-2", display_name: "Modelo fictício", visibility: "list" },
            { slug: "oculto", display_name: "Oculto", visibility: "hide" },
          ],
        }),
      ),
    );
    expect(await listarModelosChatGPT("conta", f)).toEqual([
      { id: "m-2", nome: "Modelo fictício" },
    ]);
    expect(f.mock.calls[0]?.[0]).toBe("https://api.openai.com/v1/models");
  });
});

it("importação para outro host preserva seu ID e não ativa uma cobrança", async () => {
  await semear();
  const source = pasta;
  const sourceHost = (await lerCofre()).hostId;
  const dest = await mkdtemp(join(tmpdir(), "janete-vm-test-"));
  try {
    vi.stubEnv("JANETE_CHATGPT_DIR", dest);
    const destHost = await alterarCofre((v) => v.hostId);
    await importarRegistro(source);
    const v = await lerCofre();
    expect(v.hostId).toBe(destHost);
    expect(v.hostId).not.toBe(sourceHost);
    expect(v.selecionado).toBe(false);
    expect(v.registros[0]?.clientId).toBe("client-falso");
    expect(v.registros[0]?.refreshToken).toBe("refresh-falso");
  } finally {
    await rm(dest, { recursive: true, force: true });
  }
});

it("listener loopback valida state e encerra consentimento recusado sem chamar OpenAI", async () => {
  const url = new URL(await iniciarLogin());
  // Cliques repetidos retomam o mesmo PKCE/state até a tentativa terminar.
  expect(await iniciarLogin()).toBe(url.href);
  const callback = new URL(url.searchParams.get("redirect_uri")!);
  expect(callback.hostname).toBe("127.0.0.1");
  expect(callback.pathname).toBe("/auth/callback");
  callback.searchParams.set("state", "incorreto");
  callback.searchParams.set("error", "access_denied");
  expect((await fetch(callback)).status).toBe(400);
  callback.searchParams.set("state", url.searchParams.get("state")!);
  const r = await fetch(callback);
  expect(r.status).toBe(400);
  expect(await r.text()).toContain("recusada");
  expect((await estadoPublico()).situacao).toBe("recusado");
});

it("sucesso limpa falha transitória sem liberar cota detectada em outra rodada", async () => {
  await semear();
  await alterarCofre((v) => {
    v.modelo = "modelo-falso";
    v.situacao = "indisponivel";
  });
  await registrarSucesso("conta", "modelo-falso");
  expect((await estadoPublico()).situacao).toBe("ativo");
  await alterarCofre((v) => {
    v.situacao = "cota";
  });
  await registrarSucesso("conta", "modelo-falso");
  expect((await estadoPublico()).situacao).toBe("cota");
});

it("a reautorização nunca expõe tokens anteriores ao navegador", async () => {
  await semear();
  const v = await lerCofre();
  const { url } = prepararAutorizacao(
    v.hostId,
    "http://127.0.0.1:1234/auth/callback",
    v.registros[0],
  );
  expect(new URL(url).searchParams.get("client_id")).toBe("client-falso");
  expect(url).not.toMatch(/id_token_hint|id-falso|acesso-falso|refresh-falso/);
});

it.each([true, false])(
  "após recusa retorna à tela de origem sem parâmetros OAuth (onboarding=%s)",
  async (onboarding) => {
    const { executarConfiguracao } = await import("./configuracao.server");
    const origem = "http://127.0.0.1:18123";
    const r = await executarConfiguracao(
      { acao: "entrar", onboarding },
      origem + "/_serverFn",
      origem,
    );
    if (!r.ok || !("url" in r) || !r.url) throw new Error("Faltou iniciar OAuth");
    const inicio = new URL(r.url);
    const callback = new URL(inicio.searchParams.get("redirect_uri")!);
    callback.searchParams.set("state", inicio.searchParams.get("state")!);
    callback.searchParams.set("error", "access_denied");
    callback.searchParams.set("next", "https://exemplo.invalid");
    const resposta = await fetch(callback, { redirect: "manual" });
    expect(resposta.status).toBe(303);
    expect(resposta.headers.get("location")).toBe(
      origem + (onboarding ? "/onboarding" : "/app/configuracao"),
    );
    expect((await estadoPublico()).situacao).toBe("recusado");
  },
);

it("não inicia autorização para outra origem, mesmo local", async () => {
  const { executarConfiguracao } = await import("./configuracao.server");
  expect(
    await executarConfiguracao(
      { acao: "entrar" },
      "http://127.0.0.1:18123/_serverFn",
      "http://127.0.0.1:8080",
    ),
  ).toMatchObject({ ok: false });
});

describe("recuperação explícita de cota", () => {
  async function preparar() {
    await semear();
    await alterarCofre((v) => {
      v.modelo = "modelo-falso";
      v.situacao = "cota";
    });
    const rede = vi.fn();
    vi.stubGlobal("fetch", rede);
    const { executarConfiguracao } = await import("./configuracao.server");
    return {
      rede,
      retomar: (modelo: string) =>
        executarConfiguracao(
          { acao: "retomar", conta: "conta", modelo },
          "http://127.0.0.1:8080/",
          "http://127.0.0.1:8080",
        ),
    };
  }
  it("não altera um bloqueio com seleção antiga nem faz chamadas externas", async () => {
    const { rede, retomar } = await preparar();
    expect((await retomar("outro")).ok).toBe(false);
    expect((await lerCofre()).situacao).toBe("cota");
    expect(rede).not.toHaveBeenCalled();
  });
  it("a tentativa só vira ativa quando o provedor confirmar", async () => {
    const { rede, retomar } = await preparar();
    expect(await retomar("modelo-falso")).toMatchObject({
      ok: true,
      estado: { situacao: "retomando", selecionado: true },
    });
    expect((await retomar("modelo-falso")).ok).toBe(false);
    expect((await estadoPublico()).situacao).toBe("retomando");
    expect(rede).not.toHaveBeenCalled();
    await registrarSucesso("conta", "modelo-falso");
    expect((await estadoPublico()).situacao).toBe("ativo");
  });
  it("sem renovação disponível o painel pede reconexão e mantém a cobrança", async () => {
    const { retomar } = await preparar();
    await alterarCofre((v) => {
      v.registros[0]!.expiresAt = 0;
      delete v.registros[0]!.refreshToken;
    });
    expect((await retomar("modelo-falso")).ok).toBe(false);
    expect(await estadoPublico()).toMatchObject({ selecionado: true, situacao: "expirado" });
  });
});

describe("login pelo painel aberto no domínio (VPS)", () => {
  async function respostaTokens(nonce: string) {
    return new Response(
      JSON.stringify({
        access_token: "access-simulado",
        refresh_token: "refresh-simulado",
        id_token: await jwt(nonce),
        token_type: "Bearer",
        expires_in: 3600,
        scope: SCOPES,
      }),
    );
  }
  async function iniciar() {
    const url = new URL(await iniciarLoginRemoto());
    const q = url.searchParams;
    expect(q.get("redirect_uri")).toBe(REDIRECT_COLAR);
    const host = await alterarCofre((v) => v.hostId);
    expect(q.get("ext_agent_host_id")).toBe(host);
    return q;
  }
  function retorno(state: string, extra: Record<string, string> = {}) {
    const r = new URL(REDIRECT_COLAR);
    r.search = new URLSearchParams({ state, code: "codigo-falso", client_id: "client-falso", ...extra }).toString();
    return r.href;
  }

  it("o painel remoto recebe o link e a instrução de colar, sem listener", async () => {
    const { executarConfiguracao } = await import("./configuracao.server");
    const r = await executarConfiguracao(
      { acao: "entrar" },
      "http://janete.exemplo.invalid/_serverFn",
      "https://janete.exemplo.invalid",
    );
    expect(r).toMatchObject({ ok: true, colar: true });
    expect(new URL((r as { url: string }).url).searchParams.get("redirect_uri")).toBe(REDIRECT_COLAR);
  });

  it("recusa pedido de outra origem também no domínio", async () => {
    const { executarConfiguracao } = await import("./configuracao.server");
    expect(
      await executarConfiguracao(
        { acao: "entrar" },
        "http://janete.exemplo.invalid/_serverFn",
        "https://outro.exemplo.invalid",
      ),
    ).toMatchObject({ ok: false });
  });

  it("o endereço colado conclui a conexão com PKCE e guarda a conta no cofre", async () => {
    const q = await iniciar();
    const v = await lerCofre();
    expect(v.registros).toHaveLength(0);
    // nonce está no pendente: recupera pela troca simulada
    let nonce = q.get("nonce")!;
    const f = vi.fn().mockImplementation(async () => respostaTokens(nonce));
    await concluirLoginColado("  " + retorno(q.get("state")!) + "  ", f, keys);
    const body = f.mock.calls[0]?.[1].body as URLSearchParams;
    expect(body.get("redirect_uri")).toBe(REDIRECT_COLAR);
    expect(body.get("code")).toBe("codigo-falso");
    expect(body.get("code_verifier")).toBeTruthy();
    const depois = await estadoPublico();
    expect(depois.situacao).toBe("autorizado");
    expect(depois.contas).toHaveLength(1);
    // uso único
    nonce = "outro";
    await expect(concluirLoginColado(retorno(q.get("state")!), f, keys)).rejects.toMatchObject({
      situacao: "colado_expirado",
    });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it.each([
    "não é um endereço",
    "https://evil.invalid/auth/callback?state=x&code=y",
    "http://127.0.0.1:1456/outro?state=x&code=y",
    "http://127.0.0.1:9999/auth/callback?state=x&code=y",
    "http://127.0.0.1:1456/auth/callback?code=y",
  ])("rejeita endereço que não é o retorno (%s) sem chamar a OpenAI", async (e) => {
    await iniciar();
    const f = vi.fn();
    await expect(concluirLoginColado(e, f, keys)).rejects.toMatchObject({ situacao: "colado" });
    expect(f).not.toHaveBeenCalled();
  });

  it("state diferente não troca código", async () => {
    await iniciar();
    const f = vi.fn();
    await expect(concluirLoginColado(retorno("state-errado"), f, keys)).rejects.toMatchObject({
      situacao: "colado_expirado",
    });
    expect(f).not.toHaveBeenCalled();
  });

  it("recusa na autorização é registrada sem trocar código", async () => {
    const q = await iniciar();
    const f = vi.fn();
    await expect(
      concluirLoginColado(retorno(q.get("state")!, { error: "access_denied" }), f, keys),
    ).rejects.toMatchObject({ situacao: "recusado" });
    expect(f).not.toHaveBeenCalled();
    expect((await estadoPublico()).situacao).toBe("recusado");
  });

  it("desconectar invalida a autorização pendente", async () => {
    await semear();
    const q = await iniciar();
    await desconectar("conta", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
    const f = vi.fn().mockImplementation(async () => respostaTokens(q.get("nonce")!));
    await expect(concluirLoginColado(retorno(q.get("state")!), f, keys)).rejects.toMatchObject({
      situacao: "recusado",
    });
  });
});
