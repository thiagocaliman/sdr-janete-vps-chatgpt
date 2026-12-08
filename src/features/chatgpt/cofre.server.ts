import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { constants, type Stats } from "node:fs";
import { link, lstat, mkdir, open, realpath, rename, unlink } from "node:fs/promises";
import { homedir, hostname } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { Situacao } from "./estado";
import { ErroChatGPT } from "./erros.server";

export type Registro = {
  id: string;
  subject: string;
  email: string;
  clientId: string;
  accessToken?: string;
  refreshToken?: string;
  idToken?: string;
  scopes: string[];
  expiresAt: number;
  earliestRefreshAt?: number;
  situacao: Situacao;
};
export type Cofre = {
  versao: 1;
  hostId: string;
  selecionado: boolean;
  conta: string | null;
  modelo: string | null;
  registros: Registro[];
  situacao: Situacao;
  diagnostico?: {
    status?: number;
    codigo?: string;
    requestId?: string;
    formato?: string;
    parametro?: string;
  };
};
export function pastaCofre() {
  return resolve(
    process.env["JANETE_CHATGPT_DIR"] || join(homedir(), ".config", "janete", "chatgpt"),
  );
}
function novo(): Cofre {
  return {
    versao: 1,
    hostId: `urn:uuid:${randomUUID()}`,
    selecionado: false,
    conta: null,
    modelo: null,
    registros: [],
    situacao: "desconectado",
  };
}
const CHAVE = "chave";
const COFRE = "cofre.enc";
const TRAVA = ".lock";
const BACKUP = "backup.json";
const ausente = (e: unknown) => (e as NodeJS.ErrnoException).code === "ENOENT";
const existe = (e: unknown) => (e as NodeJS.ErrnoException).code === "EEXIST";

function privado(st: Stats) {
  return (st.mode & 0o077) === 0 && (!process.getuid || st.uid === process.getuid());
}

async function conferirPasta(pasta: string) {
  const st = await lstat(pasta);
  if (!st.isDirectory() || !privado(st)) throw new ErroChatGPT("armazenamento");
}

async function lerArquivo(arquivo: string, permitirLinkInterno = false): Promise<Buffer> {
  const fd = await open(arquivo, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const st = await fd.stat();
    if (!st.isFile() || !privado(st) || (!permitirLinkInterno && st.nlink !== 1))
      throw new ErroChatGPT("armazenamento");
    return await fd.readFile();
  } finally {
    await fd.close();
  }
}

async function criarArquivo(arquivo: string, dados: string | Buffer) {
  const fd = await open(arquivo, "wx", 0o600);
  try {
    await fd.writeFile(dados);
    await fd.sync();
  } finally {
    await fd.close();
  }
}

async function sincronizarPasta(pasta: string) {
  const fd = await open(pasta, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try {
    await fd.sync();
  } finally {
    await fd.close();
  }
}

function decifrar(chave: Buffer, bytes: Buffer): Cofre {
  const decipher = createDecipheriv("aes-256-gcm", chave, bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  const v = JSON.parse(
    Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString(),
  ) as Cofre;
  if (v.versao !== 1 || !Array.isArray(v.registros)) throw new ErroChatGPT("armazenamento");
  return v;
}

async function arquivosCofre(pasta: string) {
  await conferirPasta(pasta);
  const lerSeExiste = (nome: string) =>
    lerArquivo(join(pasta, nome)).catch((erro) => {
      if (ausente(erro)) return undefined;
      throw erro;
    });
  const [chave, bytes] = await Promise.all([lerSeExiste(CHAVE), lerSeExiste(COFRE)]);
  if (!chave && !bytes) return null;
  if (!chave || !bytes) throw new ErroChatGPT("armazenamento");
  return { chave, bytes, cofre: decifrar(chave, bytes) };
}

async function ler(pasta = pastaCofre()): Promise<Cofre> {
  try {
    return (await arquivosCofre(pasta))?.cofre ?? novo();
  } catch (erro) {
    if (ausente(erro)) return novo();
    throw new ErroChatGPT("armazenamento");
  }
}

async function gravar(pasta: string, v: Cofre) {
  const caminhoChave = join(pasta, CHAVE);
  let chave: Buffer;
  try {
    chave = await lerArquivo(caminhoChave);
  } catch (erro) {
    if (!ausente(erro)) throw erro;
    chave = randomBytes(32);
    await criarArquivo(caminhoChave, chave);
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", chave, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(v)), cipher.final()]);
  const temp = join(pasta, `${randomUUID()}.tmp`);
  try {
    await criarArquivo(temp, Buffer.concat([iv, cipher.getAuthTag(), data]));
    await rename(temp, join(pasta, COFRE));
    await sincronizarPasta(pasta);
  } finally {
    await unlink(temp).catch((erro) => {
      if (!ausente(erro)) throw erro;
    });
  }
}

type RegistroTrava = { versao: 1; id: string; pid: number; host: string };

function novaTrava(): RegistroTrava {
  return { versao: 1, id: randomUUID(), pid: process.pid, host: hostname() };
}

async function lerTrava(pasta: string): Promise<RegistroTrava | null> {
  const conteudo = await lerArquivo(join(pasta, TRAVA), true).catch((erro) => {
    if (ausente(erro)) return null;
    throw erro;
  });
  if (!conteudo) return null;
  const trava = JSON.parse(conteudo.toString()) as Partial<RegistroTrava> | null;
  if (
    trava?.versao !== 1 ||
    typeof trava.id !== "string" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(trava.id) ||
    typeof trava.pid !== "number" ||
    !Number.isInteger(trava.pid) ||
    trava.pid < 1 ||
    trava.pid > 0x7fff_ffff ||
    typeof trava.host !== "string"
  )
    throw new ErroChatGPT("armazenamento");
  return { versao: 1, id: trava.id, pid: trava.pid, host: trava.host };
}

async function comTrava<T>(pasta: string, operar: () => Promise<T>): Promise<T> {
  await conferirPasta(pasta);
  const registro = novaTrava();
  const candidato = join(pasta, `.lock-${registro.id}.tmp`);
  const lock = join(pasta, TRAVA);
  const limite = Date.now() + 15_000;
  let adquirida = false;
  try {
    try {
      await criarArquivo(candidato, JSON.stringify(registro));
      for (;;) {
        try {
          // O link publica um registro completo. EEXIST inclui a variante antiga (.lock diretório).
          await link(candidato, lock);
          adquirida = true;
          break;
        } catch (erro) {
          if (!existe(erro) || Date.now() >= limite) throw erro;
          await new Promise((esperar) => setTimeout(esperar, 50));
        }
      }
    } catch {
      throw new ErroChatGPT("armazenamento");
    } finally {
      await unlink(candidato).catch((erro) => {
        if (!ausente(erro)) throw erro;
      });
    }
    return await operar();
  } finally {
    if (adquirida) await unlink(lock);
  }
}

export async function alterarCofre<T>(fn: (v: Cofre) => Promise<T> | T): Promise<T> {
  const pasta = pastaCofre();
  await mkdir(pasta, { recursive: true, mode: 0o700 });
  return comTrava(pasta, async () => {
    const v = await ler(pasta);
    const resultado = await fn(v);
    await gravar(pasta, v);
    return resultado;
  });
}

export class ErroOperacaoCofre extends Error {
  constructor(
    public codigo:
      "trava_ativa" | "trava_invalida" | "recuperacao_em_andamento" | "backup_de_outro_host",
  ) {
    super(codigo);
  }
}

async function caminhoOperacao(caminho: string): Promise<string> {
  if (!isAbsolute(caminho)) throw new ErroChatGPT("armazenamento");
  const normalizado = resolve(caminho);
  const pai = dirname(normalizado);
  const paiReal = await realpath(pai);
  // /tmp e /var são aliases do próprio macOS; outros links no caminho são recusados.
  const paiEsperado =
    process.platform === "darwin" && /^\/(tmp|var)(\/|$)/.test(pai) ? `/private${pai}` : pai;
  if (paiReal !== paiEsperado) throw new ErroChatGPT("armazenamento");
  return join(paiReal, basename(normalizado));
}

function exigirProcessoEncerrado(trava: RegistroTrava) {
  if (trava.host !== hostname()) throw new ErroOperacaoCofre("trava_invalida");
  try {
    process.kill(trava.pid, 0);
  } catch (erro) {
    // EPERM e qualquer outra falha não provam que o processo está morto.
    if ((erro as NodeJS.ErrnoException).code === "ESRCH") return;
  }
  throw new ErroOperacaoCofre("trava_ativa");
}

export async function recuperarTrava(caminho: string): Promise<boolean> {
  const pasta = await caminhoOperacao(caminho);
  await conferirPasta(pasta);
  const trava = await lerTrava(pasta).catch(() => {
    throw new ErroOperacaoCofre("trava_invalida");
  });
  if (!trava) return false;
  exigirProcessoEncerrado(trava);

  // Dois operadores não podem recuperar a mesma geração em paralelo. Uma geração nova
  // recebe outra guarda, e a guarda antiga não bloqueia mutações de um cofre destravado.
  const guarda = join(pasta, `.recuperando-${trava.id}`);
  try {
    await criarArquivo(guarda, JSON.stringify(novaTrava()));
  } catch (erro) {
    if (existe(erro)) throw new ErroOperacaoCofre("recuperacao_em_andamento");
    throw erro;
  }
  try {
    const atual = await lerTrava(pasta);
    if (!atual || atual.id !== trava.id || atual.pid !== trava.pid || atual.host !== trava.host)
      return false;
    exigirProcessoEncerrado(atual);
    await unlink(join(pasta, TRAVA));
    await sincronizarPasta(pasta);
    return true;
  } finally {
    await unlink(guarda);
  }
}

async function gravarCopia(
  destino: string,
  arquivos: NonNullable<Awaited<ReturnType<typeof arquivosCofre>>>,
  backup: boolean,
) {
  // mkdir exclusivo: o operador sempre escolhe uma pasta ainda inexistente.
  await mkdir(destino, { mode: 0o700 });
  await comTrava(destino, async () => {
    await criarArquivo(join(destino, CHAVE), arquivos.chave);
    await criarArquivo(join(destino, COFRE), arquivos.bytes);
    if (backup)
      await criarArquivo(join(destino, BACKUP), JSON.stringify({ versao: 1, host: hostname() }));
    await sincronizarPasta(destino);
  });
  await sincronizarPasta(dirname(destino));
}

function exigirPastasDistintas(origem: string, destino: string) {
  const rel = relative(origem, destino);
  if (rel !== ".." && !rel.startsWith(`..${sep}`)) throw new ErroChatGPT("armazenamento");
}

export async function fazerBackupCofre(caminho: string, novoBackup: string) {
  const origem = await caminhoOperacao(caminho);
  const destino = await caminhoOperacao(novoBackup);
  exigirPastasDistintas(origem, destino);
  await comTrava(origem, async () => {
    const arquivos = await arquivosCofre(origem);
    if (!arquivos) throw new ErroChatGPT("armazenamento");
    await gravarCopia(destino, arquivos, true);
  });
}

export async function restaurarCofre(caminhoBackup: string, novoCofre: string) {
  const origem = await caminhoOperacao(caminhoBackup);
  const destino = await caminhoOperacao(novoCofre);
  exigirPastasDistintas(origem, destino);
  await conferirPasta(origem);
  const backup = JSON.parse((await lerArquivo(join(origem, BACKUP))).toString()) as {
    versao?: number;
    host?: string;
  } | null;
  if (backup?.versao !== 1 || typeof backup.host !== "string")
    throw new ErroChatGPT("armazenamento");
  if (backup.host !== hostname()) throw new ErroOperacaoCofre("backup_de_outro_host");
  const arquivos = await arquivosCofre(origem);
  if (!arquivos) throw new ErroChatGPT("armazenamento");
  await gravarCopia(destino, arquivos, false);
}
export const lerCofre = ler;
export function limparTokens(r: Registro) {
  delete r.accessToken;
  delete r.refreshToken;
  delete r.idToken;
  r.expiresAt = 0;
  r.situacao = "expirado";
}

/** Importação após transporte por SSH: nunca copia o identificador do host de origem. */
export async function importarRegistro(pastaOrigem: string, registroId?: string) {
  if (resolve(pastaOrigem) === pastaCofre()) throw new ErroChatGPT("armazenamento");
  const origem = await ler(resolve(pastaOrigem));
  const conta = origem.registros.find((r) => r.id === (registroId ?? origem.conta));
  if (!conta?.accessToken) throw new ErroChatGPT("desconectado");
  await alterarCofre((v) => {
    const existente = v.registros.find(
      (r) => r.clientId === conta.clientId && r.subject === conta.subject,
    );
    const copia = { ...conta, id: existente?.id ?? randomUUID() };
    v.registros = [...v.registros.filter((r) => r.id !== copia.id), copia];
    v.conta = copia.id;
    v.modelo = null;
    v.situacao = copia.situacao;
    // hostId e selecionado pertencem ao destino; não vêm no registro importado.
  });
}
