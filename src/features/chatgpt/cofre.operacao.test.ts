// @vitest-environment node
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  chmod,
  link,
  mkdir,
  mkdtemp,
  readFile,
  readlink,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  alterarCofre,
  fazerBackupCofre,
  lerCofre,
  recuperarTrava,
  restaurarCofre,
} from "./cofre.server";

const modulo = fileURLToPath(new URL("./cofre.server.ts", import.meta.url));
const refreshFicticio = "refresh-local-ficticio";
let raiz: string;
let pasta: string;
const auxiliares = new Set<ChildProcess>();

beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), "janete-cofre-operacao-"));
  pasta = join(raiz, "cofre");
  vi.stubEnv("JANETE_CHATGPT_DIR", pasta);
});

afterEach(async () => {
  await Promise.all(
    [...auxiliares].map(async (filho) => {
      if (filho.exitCode !== null || filho.signalCode !== null) return;
      const saiu = once(filho, "exit");
      filho.kill("SIGKILL");
      await saiu;
    }),
  );
  auxiliares.clear();
  vi.unstubAllEnvs();
  await rm(raiz, { recursive: true, force: true });
});

async function semear() {
  return alterarCofre((v) => {
    v.selecionado = true;
    v.modelo = "modelo-ficticio";
    v.conta = "conta-ficticia";
    v.situacao = "ativo";
    v.registros.push({
      id: "conta-ficticia",
      subject: "pessoa-ficticia",
      email: "teste@example.invalid",
      accessToken: "acesso-local-ficticio",
      refreshToken: refreshFicticio,
      clientId: "cliente-ficticio",
      scopes: [],
      expiresAt: 12345678,
      situacao: "ativo",
    });
    return v.hostId;
  });
}

function iniciarFilho(codigo: string) {
  const filho = spawn("bun", ["--no-env-file", "-e", codigo], {
    env: { PATH: process.env["PATH"] ?? "", JANETE_CHATGPT_DIR: pasta },
    stdio: ["ignore", "pipe", "ignore"],
  });
  auxiliares.add(filho);
  return filho;
}

function aguardarTrava(filho: ChildProcess) {
  return new Promise<void>((chegou, falhou) => {
    filho.once("error", falhou);
    filho.once("exit", () => falhou(new Error("O processo saiu antes de obter a trava.")));
    filho.stdout!.once("data", (dados: Buffer) => {
      if (dados.toString().includes("pronto")) chegou();
      else falhou(new Error("O processo não confirmou a trava de teste."));
    });
  });
}

describe("trava operacional do cofre", () => {
  it("verifica processo real, recusa trava ativa e recupera queda sem reverter dados", async () => {
    const host = await semear();
    const filho = iniciarFilho(`
      import { alterarCofre } from ${JSON.stringify(modulo)};
      await alterarCofre(async (cofre) => {
        cofre.modelo = "alteracao-interrompida";
        process.stdout.write("pronto\\n");
        await new Promise(() => setInterval(() => {}, 1000));
      });
    `);
    await aguardarTrava(filho);
    await expect(recuperarTrava(pasta)).rejects.toMatchObject({ codigo: "trava_ativa" });
    expect((await lerCofre()).modelo).toBe("modelo-ficticio");
    const saiu = once(filho, "exit");
    filho.kill("SIGKILL");
    await saiu;
    const resultados = await Promise.allSettled([recuperarTrava(pasta), recuperarTrava(pasta)]);
    expect(resultados.filter((r) => r.status === "fulfilled" && r.value === true)).toHaveLength(1);
    await expect(recuperarTrava(pasta)).resolves.toBe(false);
    await alterarCofre((cofre) => {
      cofre.modelo = "modelo-apos-queda";
    });
    expect(await lerCofre()).toMatchObject({
      hostId: host,
      modelo: "modelo-apos-queda",
      registros: [{ refreshToken: refreshFicticio }],
    });
  });

  it("recusa destravar estado legado, trava de outro host e links simbólicos", async () => {
    await semear();
    const lock = join(pasta, ".lock");
    await mkdir(lock, { mode: 0o700 });
    await expect(recuperarTrava(pasta)).rejects.toMatchObject({ codigo: "trava_invalida" });
    await rm(lock, { recursive: true });
    await writeFile(
      lock,
      JSON.stringify({
        versao: 1,
        pid: 1,
        id: randomUUID(),
        host: `${hostname()}-alternativo`,
      }),
      { mode: 0o600 },
    );
    await expect(recuperarTrava(pasta)).rejects.toMatchObject({ codigo: "trava_invalida" });
    await rm(lock);
    await symlink(join(pasta, "chave"), lock);
    await expect(recuperarTrava(pasta)).rejects.toMatchObject({ codigo: "trava_invalida" });
    expect(await readlink(lock)).toBe(join(pasta, "chave"));
  });
});

describe("persistência e cópia do cofre", () => {
  it("reabre os mesmos dados após o processo gravador sair", async () => {
    const filho = iniciarFilho(`
      import { alterarCofre } from ${JSON.stringify(modulo)};
      await alterarCofre((cofre) => { cofre.modelo = "gravado-em-outro-processo"; });
    `);
    const [codigo] = await once(filho, "exit");
    expect(codigo).toBe(0);
    expect((await lerCofre()).modelo).toBe("gravado-em-outro-processo");
  });

  it("faz backup protegido e restaura a mesma instalação sem sobrescrever os originais", async () => {
    const hostId = await semear();
    const backup = join(raiz, "backup");
    const restaurado = join(raiz, "restaurado");
    await fazerBackupCofre(pasta, backup);
    await expect(fazerBackupCofre(pasta, backup)).rejects.toMatchObject({ code: "EEXIST" });
    await alterarCofre((v) => {
      v.modelo = "mudanca-posterior";
    });
    await restaurarCofre(backup, restaurado);
    await expect(restaurarCofre(backup, pasta)).rejects.toMatchObject({ code: "EEXIST" });
    expect((await lerCofre()).modelo).toBe("mudanca-posterior");
    expect(await lerCofre(restaurado)).toMatchObject({
      hostId,
      modelo: "modelo-ficticio",
      selecionado: true,
      registros: [{ refreshToken: refreshFicticio }],
    });
    for (const diretorio of [backup, restaurado]) {
      expect((await stat(diretorio)).mode & 0o777).toBe(0o700);
      expect((await stat(join(diretorio, "cofre.enc"))).mode & 0o777).toBe(0o600);
      expect((await stat(join(diretorio, "chave"))).mode & 0o777).toBe(0o600);
      expect(
        (await readFile(join(diretorio, "cofre.enc"))).includes(Buffer.from(refreshFicticio)),
      ).toBe(false);
    }
  });

  it("rejeita link no caminho e um backup adulterado ou com permissões abertas", async () => {
    await semear();
    const backup = join(raiz, "backup");
    await fazerBackupCofre(pasta, backup);
    const atalho = join(raiz, "atalho");
    await symlink(backup, atalho);
    await expect(restaurarCofre(atalho, join(raiz, "restaurado1"))).rejects.toBeDefined();
    await expect(fazerBackupCofre(pasta, join(atalho, "outro"))).rejects.toBeDefined();
    const chave = join(backup, "chave");
    await chmod(chave, 0o644);
    await expect(restaurarCofre(backup, join(raiz, "restaurado2"))).rejects.toBeDefined();
    await chmod(chave, 0o600);
    const outroLink = join(raiz, "hardlink");
    await link(chave, outroLink);
    await expect(restaurarCofre(backup, join(raiz, "restaurado3"))).rejects.toBeDefined();
    await rm(outroLink);
    await writeFile(join(backup, "cofre.enc"), Buffer.alloc(32));
    await expect(restaurarCofre(backup, join(raiz, "restaurado4"))).rejects.toBeDefined();
    expect((await lerCofre()).modelo).toBe("modelo-ficticio");
  });
});
