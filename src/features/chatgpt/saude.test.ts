// @vitest-environment node
import { describe, expect, it } from "vitest";
import { resumirSaudePlano } from "./saude.server";
import { lerCerebro } from "../plataforma/configuracao/leitura";
import type { Cofre } from "./cofre.server";
const cofre: Cofre = {
  versao: 1,
  hostId: "teste",
  selecionado: true,
  conta: "conta",
  modelo: "modelo-teste",
  situacao: "ativo",
  registros: [
    {
      id: "conta",
      subject: "pessoa",
      email: "privado@example.invalid",
      clientId: "cliente-privado",
      accessToken: "segredo-acesso",
      refreshToken: "segredo-renovacao",
      scopes: ["chatgpt.tokens.use.direct", "resource.invoke"],
      expiresAt: 9999999999999,
      situacao: "autorizado",
    },
  ],
};
describe("saúde do provedor de texto", () => {
  it("plano ativo funciona sem chave de API e não expõe credenciais ou identidade", () => {
    const p = resumirSaudePlano(cofre, false);
    expect(lerCerebro({ chaves: [] }, true, p)).toMatchObject({
      ok: true,
      conhecida: true,
      chave: null,
      preco: "",
      nomeModelo: "modelo-teste",
    });
    const text = JSON.stringify(p);
    for (const privado of [
      "privado@",
      "cliente-privado",
      "segredo-",
      "subject",
      "refreshToken",
      "accessToken",
    ])
      expect(text).not.toContain(privado);
  });
  it.each(["cota", "expirado", "recusado", "inelegivel", "indisponivel"] as const)(
    "falha %s aparece como problema no plano",
    (situacao) => {
      const p = resumirSaudePlano({ ...cofre, situacao }, false);
      expect(p).toMatchObject({ ok: false, selecionado: true, situacao });
      expect(lerCerebro({ chaves: [] }, true, p).plano?.mensagem).toBe(p.mensagem);
    },
  );
  it("autorização sem modelo não é um cérebro ativo", () =>
    expect(resumirSaudePlano({ ...cofre, modelo: null }, false)).toMatchObject({
      ok: false,
      situacao: "autorizado",
    }));
  it("token expirado sem renovação precisa reconectar", () =>
    expect(
      resumirSaudePlano(
        {
          ...cofre,
          registros: [{ ...cofre.registros[0]!, expiresAt: 0, refreshToken: "" }],
        },
        false,
      ),
    ).toMatchObject({ ok: false, situacao: "expirado" }));
  it("expiração renovável não finge revogação, bloqueio do WhatsApp é separado", () =>
    expect(
      resumirSaudePlano({ ...cofre, registros: [{ ...cofre.registros[0]!, expiresAt: 0 }] }, true),
    ).toMatchObject({ ok: true, atendimentoBloqueado: true }));
  it("chave de API continua sendo lida quando plano foi desmarcado", () =>
    expect(
      lerCerebro({ chaves: [] }, true, resumirSaudePlano({ ...cofre, selecionado: false }, false)),
    ).toMatchObject({ ok: false, situacao: "removida" }));
});
