// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { COLUNAS_CHAVE_IA, COLUNAS_CONEXAO } from "@/features/plataforma/dados/colunas";
import { bancoChatGPTLocal } from "./banco-chatgpt-local";

let db: Awaited<ReturnType<typeof bancoChatGPTLocal>>;
const dono = randomUUID();
const atendente = randomUUID();
const inativo = randomUUID();

beforeAll(async () => {
  db = await bancoChatGPTLocal();
  // Só a primeira conta é promovida pelo próprio gatilho do instalador.
  await db.query("insert into auth.users(id,email) values ($1,'dono@example.invalid')", [dono]);
  await db.query(
    "insert into auth.users(id,email) values ($1,'a@example.invalid'), ($2,'i@example.invalid')",
    [atendente, inativo],
  );
  await db.query(
    `insert into membros(user_id,nome,email,papel,ativo) values
    ($1,'Atendente','a@example.invalid','atendente',true),
    ($2,'Inativo','i@example.invalid','admin',false)`,
    [atendente, inativo],
  );
}, 60_000);
afterAll(async () => {
  await db?.close();
});
beforeEach(async () => {
  await db.exec("begin");
});
afterEach(async () => {
  await db.exec("rollback");
});

// Uma recusa não deve invalidar a transação que isola o restante do cenário.
async function recusa(sql: string, mensagem: RegExp, args: unknown[] = []) {
  await db.exec("savepoint tentativa");
  try {
    await expect(db.query(sql, args)).rejects.toThrow(mensagem);
  } finally {
    await db.exec("rollback to tentativa; release tentativa");
  }
}

const concluir = "select public.concluir_onboarding_verificado($1, $2) as data";
const conectar =
  "insert into conexoes(gateway,nome,id_externo,ativa,status) values ('evolution','Teste','local',true,'conectada')";

it("a primeira conta tem user_id de administrador ativo e começa com o onboarding pendente", async () => {
  expect(
    (await db.query("select user_id, papel, ativo from membros where user_id = $1", [dono])).rows,
  ).toEqual([{ user_id: dono, papel: "admin", ativo: true }]);
  expect((await db.query("select onboarding_concluido_em from configuracao")).rows).toEqual([
    { onboarding_concluido_em: null },
  ]);
}, 30_000);

it.each(["anon", "authenticated"])(
  "%s não executa RPCs internas nem lê os segredos",
  async (papel) => {
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [dono]);
    await db.exec("set local role " + papel);
    await recusa("select public.concluir_onboarding()", /permission denied/);
    await recusa(concluir, /permission denied/, [dono, true]);
    await recusa("select id from public.pegar_rodadas(1)", /permission denied/);
    await recusa("select chave from public.motor", /permission denied/);
    await recusa("select parametros from public.conexoes", /permission denied/);
    await recusa("select workspace_id from public.ia_chaves", /permission denied/);
    await recusa("select segredos from public.conexoes", /permission denied/);
    await recusa("select chave_cifrada from public.ia_chaves", /permission denied/);
    const internas = [
      "pegar_rodadas",
      "pegar_envios",
      "concluir_rodada",
      "falhar_rodada",
      "registrar_entrada",
      "contato_por_ids",
      "conversa_do_contato",
      "janete_atualizar_contato",
      "janete_mover_etapa",
      "janete_passar_para_humano",
      "preparar_copia",
    ];
    const { rows } = await db.query<{ proname: string; navegador: boolean; servidor: boolean }>(
      `select proname, has_function_privilege(current_user, oid, 'EXECUTE') as navegador,
       has_function_privilege('service_role', oid, 'EXECUTE') as servidor
     from pg_proc where pronamespace = 'public'::regnamespace and proname = any($1::text[])`,
      [internas],
    );
    expect(rows).toHaveLength(internas.length);
    expect(rows.filter((r) => r.navegador || !r.servidor)).toEqual([]);
  },
  30_000,
);

it("a equipe mantém as colunas públicas das telas e o RLS esconde as chaves de outros perfis", async () => {
  await db.exec(conectar);
  await db.exec(
    "insert into ia_chaves(finalidade,provedor,modelo) values ('resposta','openai','teste')",
  );
  await db.exec("set local role authenticated");
  for (const [id, n] of [
    [dono, 1],
    [atendente, 0],
  ] as const) {
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [id]);
    expect((await db.query("select " + COLUNAS_CONEXAO + " from conexoes")).rows).toHaveLength(1);
    expect((await db.query("select " + COLUNAS_CHAVE_IA + " from ia_chaves")).rows).toHaveLength(n);
  }
}, 30_000);

it("a função de serviço exige admin ativo e conexão válida e permite plano sem chave uma única vez", async () => {
  await db.exec("set local role service_role");
  for (const id of [atendente, inativo, randomUUID()])
    await recusa(concluir, /sem_acesso/, [id, true]);
  for (const plano of [false, true]) await recusa(concluir, /sem_conexao_ativa/, [dono, plano]);
  await db.exec(conectar);
  await db.exec("update conexoes set status='desconectada'");
  await recusa(concluir, /sem_conexao_ativa/, [dono, true]);
  await db.exec("update conexoes set status='conectada', ativa=false");
  await recusa(concluir, /sem_conexao_ativa/, [dono, true]);
  await db.exec("update conexoes set ativa=true");
  const primeira = await db.query(concluir, [dono, true]);
  expect(primeira.rows).toEqual([{ data: expect.any(Date) }]);
  // now() é constante em uma transação. Uma sentinela diferente prova que a data não foi trocada.
  await db.exec("update configuracao set onboarding_concluido_em = now() - interval '1 day'");
  const sentinela = await db.query("select onboarding_concluido_em as data from configuracao");
  expect((await db.query(concluir, [dono, true])).rows).toEqual(sentinela.rows);
  expect((await db.query("select onboarding_concluido_em as data from configuracao")).rows).toEqual(
    sentinela.rows,
  );
}, 30_000);

it("sem plano só a chave de resposta ativa com cifra e modelo permite concluir", async () => {
  await db.exec("set local role service_role");
  await db.exec(conectar);
  await recusa(concluir, /sem_permissao/, [dono, null]);
  await recusa(concluir, /sem_permissao/, [dono, false]);
  await db.exec(
    "insert into ia_chaves(finalidade,provedor,modelo) values ('resposta','openai','teste')",
  );
  await recusa(concluir, /sem_permissao/, [dono, false]);
  await db.exec("update ia_chaves set status='invalida', chave_cifrada='v1:YWJj:ZGVm'");
  await recusa(concluir, /sem_permissao/, [dono, false]);
  await db.exec("update ia_chaves set status='ativa', modelo=' '");
  await recusa(concluir, /sem_permissao/, [dono, false]);
  await db.exec("update ia_chaves set modelo='teste'");
  expect((await db.query(concluir, [dono, false])).rows).toEqual([{ data: expect.any(Date) }]);
}, 30_000);
