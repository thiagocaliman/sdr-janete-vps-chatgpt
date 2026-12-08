import type { PGlite } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";

// O cliente Supabase real monta as requisições. Esta ponte traduz somente o
// subconjunto de PostgREST usado pelo fluxo de texto. Nenhum socket é aberto.
function nome(valor: string) {
  if (!/^[a-z_][a-z_0-9]*$/.test(valor)) throw new Error("Identificador inesperado");
  return '"' + valor + '"';
}

export function clienteDoMotor(db: PGlite) {
  const erros: string[] = [];
  const leiturasPagas: string[] = [];
  const url = "https://janete.invalid";
  const cliente = createClient(url, "teste-sem-credencial", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init) => {
        const req = new Request(input, init);
        const { origin, pathname, searchParams: params } = new URL(req.url);
        const objeto = pathname.split("/").at(-1)!;
        const args: unknown[] = [];
        const parametro = (v: unknown) => {
          args.push(v !== null && typeof v === "object" ? JSON.stringify(v) : v);
          return "$" + args.length;
        };
        try {
          if (origin !== url || !pathname.startsWith("/rest/v1/"))
            throw new Error("Destino inesperado");
          const corpo: Record<string, unknown> = req.body ? await req.json() : {};
          if (pathname.startsWith("/rest/v1/rpc/") && req.method === "POST") {
            const pares = Object.entries(corpo).map(([k, v]) => nome(k) + " => " + parametro(v));
            const sql = "select * from public." + nome(objeto) + "(" + pares.join(",") + ")";
            return Response.json((await db.query(sql, args)).rows);
          }
          if (objeto === "ia_chaves" && params.get("finalidade") !== "eq.voz")
            leiturasPagas.push(objeto);
          const tabela = "public." + nome(objeto);
          const filtros: string[] = [];
          let ordem = "";
          let limite = "";
          let colunas = "";
          for (const [k, v] of params) {
            if (k === "select") {
              colunas =
                v === "*" && objeto === "contexto_versoes" ? "*" : v.split(",").map(nome).join(",");
            } else if (k === "order") {
              ordem =
                " order by " +
                v
                  .split(",")
                  .map((item) => {
                    const [campo, sentido] = item.split(".");
                    if (sentido !== "asc" && sentido !== "desc")
                      throw new Error("Ordem inesperada");
                    return nome(campo!) + " " + sentido;
                  })
                  .join(",");
            } else if (k === "limit") limite = " limit " + parametro(Number(v));
            else if (k === "or") {
              const partes =
                /^\(direcao\.neq\.entrada,rodada_id\.eq\."([^"]+)",momento\.lte\."([^"]+)"\)$/.exec(
                  v,
                );
              if (!partes) throw new Error("Filtro de histórico inesperado");
              filtros.push(
                "(direcao <> 'entrada' or rodada_id = " +
                  parametro(partes[1]) +
                  " or momento <= " +
                  parametro(partes[2]) +
                  ")",
              );
            } else if (v === "not.in.(cancelada,falhou)")
              filtros.push(nome(k) + " not in ('cancelada','falhou')");
            else if (v === "is.null") filtros.push(nome(k) + " is null");
            else if (v.startsWith("eq.")) filtros.push(nome(k) + " = " + parametro(v.slice(3)));
            else if (v.startsWith("neq.")) filtros.push(nome(k) + " <> " + parametro(v.slice(4)));
            else throw new Error("Filtro inesperado");
          }
          const onde = filtros.length ? " where " + filtros.join(" and ") : "";
          if (req.method === "GET" && colunas) {
            const sql = "select " + colunas + " from " + tabela + onde + ordem + limite;
            return Response.json((await db.query(sql, args)).rows);
          }
          if (req.method === "PATCH" && objeto === "rodadas" && params.has("id")) {
            const campos = Object.entries(corpo).map(([k, v]) => nome(k) + " = " + parametro(v));
            await db.query("update " + tabela + " set " + campos.join(",") + onde, args);
            return new Response(null, { status: 204 });
          }
          throw new Error("Operação inesperada");
        } catch (erro) {
          const { message, code } = erro as Error & { code?: string };
          erros.push(objeto + " " + message);
          return Response.json({ message, code: code ?? "PONTE" }, { status: 400 });
        }
      },
    },
  });
  return { cliente, erros, leiturasPagas };
}
