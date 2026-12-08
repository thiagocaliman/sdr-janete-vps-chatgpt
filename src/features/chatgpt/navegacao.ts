const AUTORIZACAO = "https://auth.openai.com";

function conferir(url: string) {
  const destino = new URL(url);
  if (destino.origin !== AUTORIZACAO) throw new Error("Destino de autorização inválido.");
  return destino.href;
}

// A mesma aba funciona também em navegadores embutidos que bloqueiam pop-ups.
export function abrirAutorizacao(url: string) {
  window.location.assign(conferir(url));
}

/** Painel aberto pelo domínio: a aba foi aberta no clique e recebe a autorização. */
export function abrirEmOutraAba(aba: Window, url: string) {
  aba.opener = null;
  aba.location.href = conferir(url);
}

export function ehLocal(hostname: string) {
  return ["127.0.0.1", "localhost", "[::1]", "::1"].includes(hostname);
}
