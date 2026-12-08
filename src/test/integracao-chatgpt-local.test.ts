// @vitest-environment node
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { alterarCofre } from "@/features/chatgpt/cofre.server";
import { estadoPublico } from "@/features/chatgpt/oauth.server";
import { saudePlanoServidor } from "@/features/chatgpt/saude.server";
import { registrarEntrada } from "@/features/mensageria/nucleo/banco.server";
import { rodarCiclo } from "@/features/mensageria/nucleo/ciclo.server";
import type { PedidoEnvio } from "@/features/mensageria/nucleo/tipos";
import { bancoChatGPTLocal } from "./banco-chatgpt-local";
import { clienteDoMotor } from "./postgrest-chatgpt-local";

const teste = vi.hoisted(() => ({
  ponte: null as ReturnType<typeof clienteDoMotor> | null,
  enviados: [] as PedidoEnvio[],
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() {
    return teste.ponte!.cliente;
  },
}));
vi.mock("@/features/mensageria/gateways", () => ({
  adaptadorDe: () => ({
    marcarLidaEDigitando: async () => {},
    enviar: async (pedido: PedidoEnvio) => {
      teste.enviados.push(pedido);
      return { id_externo: "saida-" + teste.enviados.length };
    },
  }),
}));
vi.mock("@/features/mensageria/nucleo/espera", () => ({ dormir: async () => {} }));

let db: Awaited<ReturnType<typeof bancoChatGPTLocal>>;
const dono = randomUUID();
const conexao = randomUUID();
const telefone = "5500000000000";
const pedidos: { instructions: string; input: unknown[] }[] = [];
const respostas: Response[] = [];
const desvios: string[] = [];
let pasta: string;

beforeAll(async () => {
  db = await bancoChatGPTLocal();
  teste.ponte = clienteDoMotor(db);
  await db.query("insert into auth.users(id,email) values ($1,'dono@example.invalid')", [dono]);
  await db.query(
    `insert into conexoes(id,gateway,nome,id_externo,ativa,status)
    values ($1,'evolution','Transporte fictício','local',true,'conectada')`,
    [conexao],
  );
  await db.exec(
    "insert into contexto_versoes(empresa_oferta) values ('Curso fictício de cerâmica')",
  );
  await db.exec("set role service_role");
  await db.query("select public.concluir_onboarding_verificado($1,true)", [dono]);
}, 60_000);
afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("begin");
  pasta = await mkdtemp(join(tmpdir(), "janete-integracao-"));
  vi.stubEnv("JANETE_CHATGPT_DIR", pasta);
  teste.enviados.length = pedidos.length = respostas.length = desvios.length = 0;
  teste.ponte!.erros.length = teste.ponte!.leiturasPagas.length = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const cabecalho = new Headers(init.headers).get("Authorization");
    const proxima = respostas.shift();
    if (
      url !== "https://api.openai.com/v1/responses" ||
      cabecalho !== "Bearer acesso-ficticio" ||
      !proxima
    ) {
      desvios.push("Chamada de rede fora do roteiro");
      throw new Error("Rede bloqueada");
    }
    pedidos.push(JSON.parse(String(init.body)));
    return proxima;
  });
  await alterarCofre((v) => {
    v.selecionado = true;
    v.conta = randomUUID();
    v.modelo = "modelo-teste";
    v.situacao = "ativo";
    v.registros = [
      {
        id: v.conta,
        subject: "teste",
        clientId: "cliente-teste",
        email: "teste@example.invalid",
        scopes: ["resource.invoke", "chatgpt.tokens.use.direct"],
        expiresAt: Date.now() + 600_000,
        accessToken: "acesso-ficticio",
        refreshToken: "renovacao-ficticia",
        idToken: "identidade-ficticia",
        situacao: "autorizado",
      },
    ];
  });
});

afterEach(async () => {
  try {
    expect(desvios).toEqual([]);
    expect(teste.ponte!.erros).toEqual([]);
    expect(teste.ponte!.leiturasPagas).toEqual([]);
    expect(respostas).toHaveLength(0);
    expect((await db.query("select count(*) as n from ia_chamadas")).rows).toEqual([{ n: 0 }]);
    const painel = [
      await estadoPublico(),
      await saudePlanoServidor(),
      teste.enviados,
      (await db.query("select ferramentas from rodadas")).rows,
    ];
    expect(JSON.stringify(painel)).not.toMatch(
      /acesso-ficticio|renovacao-ficticia|identidade-ficticia|erro-bruto/,
    );
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await db.exec("rollback");
    await rm(pasta, { recursive: true, force: true });
  }
});

function ferramenta(name: string, campos: object) {
  const output = [
    {
      type: "function_call",
      namespace: "janete",
      name,
      call_id: randomUUID(),
      arguments: JSON.stringify(campos),
    },
  ];
  const fim = JSON.stringify({ type: "response.completed", response: { output } });
  return new Response("data: " + fim + "\n\n", {
    headers: { "Content-Type": "text/event-stream" },
  });
}

function falha(status: number) {
  return Response.json({ error: { message: "erro-bruto" } }, { status });
}

async function entrada(texto: string, ordem = 1) {
  // A hora do PostgreSQL é constante dentro da transação de teste.
  const { rows } = await db.query<{ momento: Date }>(
    "select now() + $1::int * interval '1 second' as momento",
    [ordem === 1 ? -1 : 1],
  );
  const msg = {
    tipo: "texto" as const,
    texto,
    id_externo: "lead-" + ordem,
    momento: rows[0]!.momento.toISOString(),
  };
  const receber = () =>
    registrarEntrada(conexao, [{ tipo: "telefone", valor: telefone }], "Lia", msg);
  const primeira = await receber();
  expect(primeira.nova).toBe(true);
  expect(await receber()).toEqual({ ...primeira, nova: false });
  // Adianta só o prazo já armado pelo gatilho de entrada.
  await db.query(
    "update conversas set responder_apos=now() where id=$1 and responder_apos is not null",
    [primeira.conversa_id],
  );
  const ciclo = await rodarCiclo({ eventos: false, midias: false });
  expect(teste.ponte!.erros).toEqual([]);
  expect(ciclo.erros).toEqual({ eventos: [], midias: [], rodadas: [], envios: [] });
  expect(ciclo.rodadas).toEqual({ respondidas: 1, falhas: 0 });
}

const atualizar = () =>
  ferramenta("atualizar_contato", { empresa: "Ateliê Exemplo", resumo: "Quer uma turma" });
const mover = () =>
  ferramenta("mover_etapa", { etapa: "qualificado", motivo: "Confirmou interesse" });
const transferir = () => ferramenta("passar_para_humano", { motivo: "Pediu atendimento" });
const responder = (texto: string) => ferramenta("responder", { bolhas: [texto] });

it("registra e deduplica a entrada, atualiza o contato, move o funil e responde com histórico na próxima rodada", async () => {
  respostas.push(atualizar(), mover(), responder("Qual turma você prefere?"));
  await entrada("Quero o curso.");
  expect(pedidos[0]?.instructions).toContain("Curso fictício de cerâmica");
  expect(teste.enviados).toMatchObject([
    {
      tipo: "texto",
      destino: [{ tipo: "telefone", valor: telefone }],
      texto: "Qual turma você prefere?",
    },
  ]);
  expect(
    (
      await db.query(`select c.empresa, c.resumo_janete, e.chave, r.status, r.modelo, r.provedor, r.passos
    from contatos c join etapas e on c.etapa_id=e.id
    join contato_etapa_historico h on h.contato_id=c.id and h.para_etapa_id=e.id
    join rodadas r on r.id=h.rodada_id where h.ator='janete'`)
    ).rows,
  ).toEqual([
    {
      empresa: "Ateliê Exemplo",
      resumo_janete: "Quer uma turma",
      chave: "qualificado",
      status: "concluida",
      modelo: "chatgpt:modelo-teste",
      provedor: null,
      passos: 3,
    },
  ]);
  respostas.push(transferir(), responder("Vou chamar a equipe."));
  await entrada("A de sábado. Pode chamar a equipe?", 2);
  const historico = JSON.stringify(pedidos[3]?.input);
  for (const trecho of [
    "Quero o curso.",
    "Qual turma você prefere?",
    "A de sábado.",
    "Ateliê Exemplo",
  ])
    expect(historico).toContain(trecho);
  expect(
    (await db.query("select direcao, status, texto from mensagens order by momento, direcao")).rows,
  ).toEqual(
    expect.arrayContaining([
      { direcao: "saida", status: "enviada", texto: "Qual turma você prefere?" },
      { direcao: "saida", status: "enviada", texto: "Vou chamar a equipe." },
    ]),
  );
  expect((await db.query("select count(*) as n from mensagens")).rows).toEqual([{ n: 4 }]);
  expect((await db.query("select modo, motivo_humano from conversas")).rows).toEqual([
    { modo: "humano", motivo_humano: "janete_passou" },
  ]);
  expect(teste.enviados.map((p) => p.texto)).toEqual([
    "Qual turma você prefere?",
    "Vou chamar a equipe.",
  ]);
}, 30_000);

it.each([
  [401, "expirado", "chave_invalida"],
  [429, "cota", "sem_credito"],
] as const)(
  "erro %i mantém as ações confirmadas e passa para a equipe sem resposta nem API paga",
  async (status, situacao, motivo) => {
    respostas.push(atualizar(), mover(), falha(status));
    await entrada("Quero o curso.");
    expect((await saudePlanoServidor()).situacao).toBe(situacao);
    expect(teste.enviados).toEqual([]);
    expect((await db.query("select id from mensagens where direcao='saida'")).rows).toEqual([]);
    expect(
      (
        await db.query(`select c.empresa,e.chave,v.modo,v.motivo_humano,r.status,r.passos,r.foi_para_equipe,r.ferramentas
      from conversas v join contatos c on c.id=v.contato_id join etapas e on e.id=c.etapa_id
      join rodadas r on r.conversa_id=v.id`)
      ).rows,
    ).toMatchObject([
      {
        empresa: "Ateliê Exemplo",
        chave: "qualificado",
        modo: "humano",
        motivo_humano: motivo,
        status: "falhou",
        passos: 2,
        foi_para_equipe: true,
        ferramentas: [
          { ferramenta: "provedor_texto" },
          { ferramenta: "atualizar_contato", resultado: { ok: true } },
          { ferramenta: "mover_etapa", resultado: { ok: true } },
        ],
      },
    ]);
    expect(
      (await db.query("select motivo from conversa_eventos where tipo='passou'")).rows,
    ).toEqual([{ motivo }]);
  },
  30_000,
);

it("uma falha após a transferência mantém uma única passagem humana, sem bolha ou repetição", async () => {
  respostas.push(transferir(), falha(429));
  await entrada("Chame a equipe.");
  expect(teste.enviados).toEqual([]);
  expect((await db.query("select motivo from conversa_eventos where tipo='passou'")).rows).toEqual([
    { motivo: "janete_passou" },
  ]);
  expect(
    (await db.query("select passou_humano,status,ferramentas from rodadas")).rows,
  ).toMatchObject([
    {
      passou_humano: true,
      status: "concluida",
      ferramentas: [
        { ferramenta: "provedor_texto" },
        { ferramenta: "passar_para_humano", resultado: { ok: true } },
      ],
    },
  ]);
  expect((await rodarCiclo({ eventos: false, midias: false })).rodadas.respondidas).toBe(0);
}, 30_000);
