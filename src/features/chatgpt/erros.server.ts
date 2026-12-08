import type { Situacao } from "./estado";

// Diagnóstico estruturado sem corpo bruto, tokens ou mensagens do lead em logs/erros.
export class ErroChatGPT extends Error {
  constructor(
    public situacao: Situacao,
    public status?: number,
    public codigo?: string,
    public requestId?: string,
    public formato?: "error" | "detail" | "outro",
    public parametro?: string,
  ) {
    super(`chatgpt_${situacao}`);
  }
}
const terminal = new Set([
  "invalid_grant",
  "invalid_refresh_token",
  "token_expired",
  "refresh_token_expired",
  "refresh_token_invalidated",
  "refresh_token_reused",
]);
export function erroRemoto(status: number, corpo: unknown, requestId?: string): ErroChatGPT {
  const b =
    corpo !== null && typeof corpo === "object"
      ? (corpo as {
          error?: { code?: string; param?: string } | string;
          detail?: unknown;
        })
      : null;
  const raw = typeof b?.error === "string" ? b.error : b?.error?.code;
  const codigo = typeof raw === "string" && /^[a-z0-9_]{1,100}$/.test(raw) ? raw : undefined;
  const param = typeof b?.error === "object" ? b.error?.param : undefined;
  const situacao: Situacao = terminal.has(codigo ?? "")
    ? "expirado"
    : codigo === "subscription_sharing_usage_limit_exceeded" || status === 429
      ? "cota"
      : [
            "subscription_sharing_usage_unavailable",
            "subscription_sharing_user_unavailable",
          ].includes(codigo ?? "")
        ? "indisponivel"
        : codigo === "subscription_sharing_invalid_user"
          ? "expirado"
          : status === 401
            ? "expirado"
            : status === 403
              ? "inelegivel"
              : status >= 500
                ? "indisponivel"
                : "protocolo";
  return new ErroChatGPT(
    situacao,
    status,
    codigo,
    requestId,
    b?.error ? "error" : b && "detail" in b ? "detail" : "outro",
    typeof param === "string" && /^[a-zA-Z0-9_.[\]]{1,100}$/.test(param) ? param : undefined,
  );
}
export async function exigirResposta(r: Response): Promise<void> {
  if (!r.ok)
    throw erroRemoto(
      r.status,
      await r.json().catch(() => null),
      r.headers.get("x-request-id") ?? undefined,
    );
}
