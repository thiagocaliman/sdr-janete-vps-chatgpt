import { asSchema, type ModelMessage } from "ai";
import { z } from "zod";
import type { FerramentasJanete } from "../mensageria/ia/ferramentas.server";
import { ErroChatGPT, erroRemoto, exigirResposta } from "./erros.server";
import { RESOURCE } from "./oauth.server";

export type ChamadaPlano = {
  passo: number;
  ferramenta: string;
  entrada: unknown;
  resultado: unknown;
};
export type ResultadoPlano = { texto: string; chamadas: ChamadaPlano[]; passos: number };
export class FalhaRodadaPlano extends Error {
  constructor(
    public erro: unknown,
    public parcial: ResultadoPlano,
  ) {
    super("chatgpt_rodada_falhou");
  }
}
const itemSchema = z.object({ type: z.string() }).passthrough();
type Item = z.infer<typeof itemSchema>;
const chamadaSchema = z.object({
  type: z.literal("function_call"),
  name: z.string(),
  namespace: z.string().nullish(),
  call_id: z.string().min(1),
  arguments: z.string(),
});
const mensagemSchema = z
  .object({
    type: z.literal("message"),
    content: z.array(z.object({ type: z.string(), text: z.string().optional() }).passthrough()),
  })
  .passthrough();

export function historicoResponses(mensagens: ModelMessage[]): Item[] {
  return mensagens.map((m) => {
    if (m.role !== "user" && m.role !== "assistant") throw new ErroChatGPT("protocolo");
    const textType = m.role === "assistant" ? "output_text" : "input_text";
    const content =
      typeof m.content === "string"
        ? [{ type: textType, text: m.content }]
        : m.content.map((p) => {
            if (p.type === "text") return { type: textType, text: p.text };
            if (p.type === "file" && m.role === "user") {
              const data =
                p.data instanceof Uint8Array
                  ? Buffer.from(p.data).toString("base64")
                  : typeof p.data === "string"
                    ? p.data
                    : null;
              if (!data) throw new ErroChatGPT("protocolo");
              if (p.mediaType.startsWith("image/"))
                return { type: "input_image", image_url: `data:${p.mediaType};base64,${data}` };
              if (p.mediaType === "application/pdf")
                return {
                  type: "input_file",
                  filename: p.filename ?? "documento.pdf",
                  file_data: `data:application/pdf;base64,${data}`,
                };
            }
            throw new ErroChatGPT("protocolo");
          });
    return { type: "message", role: m.role, content };
  });
}

/** SSE incremental, independente de fronteiras UTF-8/chunks e com eventos multilinha.
 * Só devolve itens confirmados pelo terminal; deltas nunca acionam ferramentas/WhatsApp. */
export async function lerStream(response: Response): Promise<Item[]> {
  await exigirResposta(response);
  // O endpoint do plano pode omitir Content-Type mesmo entregando SSE válido.
  // Validamos os frames e exigimos response.completed antes de qualquer efeito.
  const contentType = response.headers.get("content-type");
  if (!response.body || (contentType && !contentType.toLowerCase().includes("text/event-stream")))
    throw new ErroChatGPT("protocolo");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let total = 0;
  function evento(frame: string): Item[] | undefined {
    const data = frame
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data || data === "[DONE]") return undefined;
    let value: unknown;
    try {
      value = JSON.parse(data);
    } catch {
      throw new ErroChatGPT("protocolo");
    }
    const ev = z
      .object({
        type: z.string(),
        response: z
          .object({ output: z.array(itemSchema).optional(), error: z.unknown().optional() })
          .passthrough()
          .optional(),
        error: z.unknown().optional(),
        code: z.string().optional(),
      })
      .passthrough()
      .parse(value);
    if (ev.type === "response.failed" || ev.type === "error")
      throw erroRemoto(
        response.status,
        { error: ev.response?.error ?? ev.error ?? { code: ev.code } },
        response.headers.get("x-request-id") ?? undefined,
      );
    if (ev.type === "response.incomplete") throw new ErroChatGPT("protocolo");
    if (ev.type === "response.completed") {
      if (!ev.response?.output) throw new ErroChatGPT("protocolo");
      return ev.response.output;
    }
    return undefined;
  }
  try {
    for (;;) {
      const { value, done } = await reader.read();
      total += value?.byteLength ?? 0;
      if (total > 12 * 1024 * 1024) throw new ErroChatGPT("protocolo");
      buffer += decoder.decode(value, { stream: !done });
      let match: RegExpExecArray | null;
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        const output = evento(frame);
        if (output) return output;
      }
      if (done) break;
    }
    throw new ErroChatGPT("protocolo");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function executarPlano(p: {
  modelo: string;
  instructions: string;
  mensagens: ModelMessage[];
  ferramentas: FerramentasJanete;
  accessToken: () => Promise<string>;
  signal: AbortSignal;
  fetcher?: typeof fetch;
  maxPassos?: number;
}): Promise<ResultadoPlano> {
  const input = historicoResponses(p.mensagens);
  const chamadas: ChamadaPlano[] = [];
  const resultado: ResultadoPlano = { texto: "", chamadas, passos: 0 };
  const tools = await Promise.all(
    Object.entries(p.ferramentas).map(async ([name, t]) => ({
      type: "function",
      name,
      description: t.description,
      parameters: await asSchema<unknown>(t.inputSchema).jsonSchema,
      strict: false,
    })),
  );
  const ids = new Set<string>();
  try {
    for (let passo = 1; passo <= (p.maxPassos ?? 6); passo++) {
      p.signal.throwIfAborted();
      const token = await p.accessToken();
      const signal = AbortSignal.any([p.signal, AbortSignal.timeout(40_000)]);
      const response = await (p.fetcher ?? fetch)(`${RESOURCE}/responses`, {
        method: "POST",
        signal,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({
          model: p.modelo,
          instructions: p.instructions,
          input,
          store: false,
          stream: true,
          include: ["reasoning.encrypted_content"],
          parallel_tool_calls: false,
          tools: [
            { type: "namespace", name: "janete", description: "Ações comerciais da Janete", tools },
          ],
        }),
      });
      const output = await lerStream(response);
      resultado.passos = passo;
      input.push(...output);
      const calls = output.filter((i) => i.type === "function_call");
      if (calls.length > 16) throw new ErroChatGPT("protocolo");
      for (const raw of calls) {
        p.signal.throwIfAborted();
        const call = chamadaSchema.parse(raw);
        if (
          call.namespace !== "janete" ||
          !Object.hasOwn(p.ferramentas, call.name) ||
          ids.has(call.call_id)
        )
          throw new ErroChatGPT("protocolo");
        ids.add(call.call_id);
        const t = p.ferramentas[call.name as keyof FerramentasJanete];
        let entrada: unknown;
        let result: unknown;
        try {
          const schema = asSchema<unknown>(t.inputSchema);
          const valid = await schema.validate?.(JSON.parse(call.arguments));
          if (!valid?.success) throw new Error();
          entrada = valid.value;
        } catch {
          result = { erro: "entrada_invalida" };
        }
        if (!result) {
          // A mesma implementação e validação de ferramentas do caminho por chave de API.
          result = await t.execute!(entrada as never, {
            toolCallId: call.call_id,
            messages: p.mensagens,
            abortSignal: p.signal,
            context: {},
          });
        }
        chamadas.push({ passo, ferramenta: call.name, entrada, resultado: result });
        input.push({
          type: "function_call_output",
          call_id: call.call_id,
          output: JSON.stringify(result),
        });
      }
      if (
        chamadas.some((c) => c.ferramenta === "responder" && (c.resultado as { ok?: boolean })?.ok)
      )
        return resultado;
      if (calls.length === 0) {
        resultado.texto = output
          .filter((i) => i.type === "message")
          .flatMap((i) => mensagemSchema.parse(i).content)
          .filter((c) => c.type === "output_text")
          .map((c) => c.text ?? "")
          .join("\n\n");
        if (
          resultado.texto ||
          chamadas.some(
            (c) => c.ferramenta === "passar_para_humano" && (c.resultado as { ok?: boolean })?.ok,
          )
        )
          return resultado;
        // Uma única oportunidade de resposta vazia, preservando todo o contexto da rodada.
        if (passo === 1) {
          input.push({
            role: "user",
            type: "message",
            content: "[Aviso do sistema] Responda à última mensagem pela ferramenta responder.",
          });
          continue;
        }
        return resultado;
      }
    }
    throw new ErroChatGPT("protocolo");
  } catch (e) {
    throw new FalhaRodadaPlano(e, resultado);
  }
}
