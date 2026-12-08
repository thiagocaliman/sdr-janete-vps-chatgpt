export const MENSAGENS = {
  desconectado: "Conecte a conta ChatGPT do dono da instalação.",
  autorizado: "Conta autorizada. Escolha um modelo para usar o plano.",
  ativo: "O texto usa o plano ChatGPT. Não há troca automática para API paga.",
  recusado: "A autorização foi recusada. O plano não foi ativado.",
  sem_permissao: "A conta entrou, mas não autorizou o uso do plano. Autorize novamente.",
  expirado: "A sessão expirou ou foi revogada. Entre novamente com a mesma conta.",
  retomando:
    "Nova tentativa liberada. A próxima resposta confirmará se o plano voltou a estar disponível.",
  cota: "O limite de uso do plano ou deste aplicativo foi atingido. Confira o uso no ChatGPT.",
  inelegivel: "Esta conta, workspace ou região não permite o uso do plano nesta integração.",
  indisponivel: "O plano está temporariamente indisponível. Tente novamente mais tarde.",
  protocolo: "A resposta não terminou corretamente ou usa um recurso incompatível.",
  armazenamento: "Não foi possível acessar as credenciais protegidas no servidor.",
  sem_acesso: "Somente o dono configurado da instalação pode gerenciar esta conexão.",
  local:
    "Não foi possível preparar a autorização neste servidor. Tente novamente em alguns instantes.",
  colado:
    "Esse endereço não é o retorno da autorização. Copie o endereço completo da barra do navegador, que começa com http://127.0.0.1:1456/auth/callback.",
  colado_expirado:
    "Essa autorização expirou ou já foi usada. Clique de novo em Continue with ChatGPT.",
} as const;
export type Situacao = keyof typeof MENSAGENS;
export type ContaPublica = { id: string; rotulo: string; situacao: Situacao };
export type EstadoPublico = {
  selecionado: boolean;
  conta: string | null;
  modelo: string | null;
  situacao: Situacao;
  mensagem: string;
  contas: ContaPublica[];
};
