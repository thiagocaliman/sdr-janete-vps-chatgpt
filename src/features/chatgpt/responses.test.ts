// @vitest-environment node
import { describe, expect, it } from "vitest";
import { lerStream, historicoResponses } from "./responses.server";
import { erroRemoto } from "./erros.server";
function stream(s: string, fragmentar = false) {
  const bytes = new TextEncoder().encode(s);
  return new Response(
    new ReadableStream({
      start(c) {
        if (fragmentar) for (const b of bytes) c.enqueue(Uint8Array.of(b));
        else c.enqueue(bytes);
        c.close();
      },
    }),
    { headers: { "Content-Type": "text/event-stream" } },
  );
}
describe("contrato HTTP/SSE", () => {
  it("aceita UTF-8, CRLF e JSON dividido em chunks de um byte", async () => {
    const output = [{ type: "message", content: [{ type: "output_text", text: "Olá, João!" }] }];
    const s = `: comentário\r\n\r\nevent: response.completed\r\ndata: ${JSON.stringify({ type: "response.completed", response: { output } })}\r\n\r\n`;
    expect(await lerStream(stream(s, true))).toEqual(output);
  });
  it("aceita SSE confirmado sem Content-Type, como observado no plano real", async () => {
    const output = [{ type: "message", content: [{ type: "output_text", text: "Teste" }] }];
    const r = stream(
      `data: ${JSON.stringify({ type: "response.completed", response: { output } })}\n\n`,
      true,
    );
    r.headers.delete("content-type");
    expect(await lerStream(r)).toEqual(output);
  });
  it("sem Content-Type ainda rejeita corpo que não é SSE e stream incompleto", async () => {
    for (const body of [
      "<html>erro</html>",
      '{"output":[]}',
      'data: {"type":"response.created"}\n\n',
    ]) {
      const r = stream(body);
      r.headers.delete("content-type");
      await expect(lerStream(r)).rejects.toThrow();
    }
  });
  it("rejeita Content-Type explicitamente incompatível", async () => {
    const r = stream('data: {"type":"response.completed","response":{"output":[]}}\n\n');
    r.headers.set("content-type", "application/json");
    await expect(lerStream(r)).rejects.toThrow();
  });
  it.each(["response.incomplete", "response.failed", "error"])("rejeita %s", async (type) => {
    await expect(lerStream(stream(`data: ${JSON.stringify({ type })}\n\n`))).rejects.toThrow();
  });
  it("rejeita fim prematuro, [DONE] e JSON inválido sem completed", async () => {
    for (const s of [
      "",
      "data: [DONE]\n\n",
      "data: nao-json\n\n",
      'data: {"type":"response.output_text.delta","delta":"Olá"}\n\n',
    ])
      await expect(lerStream(stream(s))).rejects.toThrow();
  });
  it("preserva diagnóstico sem tratar detail como código nem expor corpo", () => {
    const e = erroRemoto(403, { detail: "texto privado" }, "req-falso");
    expect(e).toMatchObject({
      status: 403,
      formato: "detail",
      requestId: "req-falso",
      situacao: "inelegivel",
    });
    expect(JSON.stringify(e)).not.toContain("texto privado");
  });
  it("mantém texto e imagens do histórico, sem role system", () => {
    expect(
      historicoResponses([
        {
          role: "user",
          content: [
            { type: "file", data: Uint8Array.of(1, 2), mediaType: "image/png" },
            { type: "text", text: "Imagem fictícia" },
          ],
        },
      ])[0],
    ).toMatchObject({
      role: "user",
      content: [
        { type: "input_image", image_url: "data:image/png;base64,AQI=" },
        { type: "input_text", text: "Imagem fictícia" },
      ],
    });
    expect(() => historicoResponses([{ role: "system", content: "não permitido" }])).toThrow();
  });
});

it("erro HTTP com corpo string também vira diagnóstico seguro", () => {
  expect(erroRemoto(503, "servidor indisponível")).toMatchObject({
    situacao: "indisponivel",
    formato: "outro",
    status: 503,
  });
});
