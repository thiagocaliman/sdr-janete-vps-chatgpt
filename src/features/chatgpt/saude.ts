import { MENSAGENS, type Situacao } from "./estado";
export type SaudePlano = {
  selecionado: boolean;
  modelo: string | null;
  situacao: Situacao | "consultando" | "sem_leitura";
  ok: boolean;
  mensagem: string;
  atendimentoBloqueado: boolean;
};
export const CONSULTANDO_PLANO: SaudePlano = {
  selecionado: true,
  modelo: null,
  situacao: "consultando",
  ok: false,
  mensagem: "Consultando o provedor de texto…",
  atendimentoBloqueado: false,
};
export function rotuloPlano(p: SaudePlano): string {
  if (p.situacao === "retomando") return "Nova tentativa liberada";
  if (p.ok) return "Plano ChatGPT ativo";
  if (p.situacao === "consultando") return "Consultando conexão";
  if (p.situacao === "sem_leitura") return "Conexão não verificada";
  if (p.situacao === "autorizado") return "Escolha um modelo";
  if (p.situacao === "cota") return "Limite do plano atingido";
  if (p.situacao === "expirado") return "Reconectar ChatGPT";
  return "Plano ChatGPT indisponível";
}
export { MENSAGENS };
