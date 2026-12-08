"""Gera um par de arquivos fechado sobre um commit, sem checkout nem remoto."""
import gzip
import hashlib
import io
from pathlib import Path, PurePosixPath
import re
from subprocess import check_output
import tarfile

RAIZ = Path(__file__).resolve().parents[1]
INCLUIR = ["banco", "instalacao", "public", "src", "package.json", "bun.lock", "bunfig.toml",
           "tsconfig.json", "vite.config.ts", "components.json", "scripts/chatgpt-cofre.ts",
           "scripts/chatgpt-credenciais.ts", "docs/operacao-cofre.md",
           ":(exclude)src/test/**", ":(exclude)src/**/*.test.*", ":(exclude)src/**/*.spec.*",
           ":(exclude)src/features/plataforma/dados/testes/**"]
OBRIGATORIOS = {"banco/01-estrutura.sql", "banco/02-inicio.sql", "instalacao/instalar.sh",
                "instalacao/dono.py", "instalacao/estado-dono.sql", "instalacao/backup.sh",
                "instalacao/conferir-banco.sql", "instalacao/ativar.sh", "instalacao/fechar-cadastro.sh",
                "src/features/chatgpt/cofre.server.ts", "src/features/chatgpt/oauth.server.ts",
                "scripts/chatgpt-cofre.ts", "package.json", "vite.config.ts", "bun.lock"}


def git(*args):
    return check_output(["git", *args], cwd=RAIZ)


def validar(arquivo):
    nomes = set()
    with tarfile.open(fileobj=io.BytesIO(arquivo), mode="r:") as pacote:
        for item in pacote:
            p = PurePosixPath(item.name)
            if (p.is_absolute() or ".." in p.parts or not (item.isfile() or item.isdir())
                    or any(x.startswith(".env") or x in {".git", ".local", "node_modules",
                           ".chatgpt", "chave", "cofre.enc", "login-url", "backup.json"}
                           or x.endswith((".pem", ".key", ".credentials.json")) for x in p.parts)):
                raise ValueError("Item privado ou tipo de arquivo não permitido no pacote.")
            if item.isfile():
                nomes.add(str(p))
                if re.search(rb"-----BEGIN [A-Z ]*PRIVATE KEY-----\s+[A-Za-z0-9+/]{36}|"
                             rb"eyJ[\w-]{18,}\.[\w-]{18,}\.[\w-]{18,}|sk-[A-Za-z0-9_-]{38,}",
                             pacote.extractfile(item).read()):
                    raise ValueError("Possível credencial no conteúdo versionado.")
    if not OBRIGATORIOS <= nomes:
        raise ValueError("O commit não contém o instalador e a integração completos.")
    return len(nomes)


def gerar():
    if git("status", "--porcelain", "--untracked-files=normal").strip():
        raise SystemExit("Há alterações locais. Revise e faça o commit antes de empacotar.")
    sha = git("rev-parse", "HEAD").decode().strip()
    dados = git("archive", "--format=tar", sha, "--", *INCLUIR)
    quantidade = validar(dados)
    arquivo = gzip.compress(dados, compresslevel=9, mtime=0)
    soma = hashlib.sha256(arquivo).hexdigest()
    script = git("show", sha + ":instalacao/instalar.sh").decode()
    for campo, valor in [("@COMMIT_JANETE@", sha), ("@DIGEST_JANETE@", soma)]:
        if script.count(campo) != 1:
            raise ValueError("Modelo de instalador inesperado.")
        script = script.replace(campo, valor)
    destino = RAIZ / "dist" / ("janete-" + sha)
    if destino.parent.is_symlink() or destino.is_symlink():
        raise SystemExit("Destino inválido.")
    destino.mkdir(parents=True, exist_ok=True)
    itens = {"janete.tar.gz": arquivo, "instalar.sh": script.encode()}
    itens["SHA256SUMS"] = "".join(hashlib.sha256(b).hexdigest() + "  " + n + "\n"
                                for n, b in itens.items()).encode()
    for nome, conteudo in itens.items():
        caminho = destino / nome
        if caminho.is_symlink() or (caminho.exists() and caminho.read_bytes() != conteudo):
            raise SystemExit("Destino ocupado por um pacote diferente. Nada foi substituído.")
    for nome, conteudo in itens.items():
        caminho = destino / nome
        if not caminho.exists():
            with caminho.open("xb") as f:
                f.write(conteudo)
    print(destino)
    print(quantidade, "arquivos. SHA-256 do pacote", soma)


if __name__ == "__main__":
    gerar()
