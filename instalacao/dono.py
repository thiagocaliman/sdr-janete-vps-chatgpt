"""Preparação privada do dono. Executar somente no host da instalação."""
import getpass
import http.client
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import warnings

BASE = Path("/opt/janete")
PASTA = "/var/lib/janete/chatgpt"
CHAVE = "JANETE_CHATGPT_OWNER_ID"
DIRETORIO = "JANETE_CHATGPT_DIR"


def conferir_id(valor):
    if not isinstance(valor, str) or not re.fullmatch(
            r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", valor):
        raise ValueError("UUID inválido")
    return valor


def consultar():
    sql = Path(__file__).with_name("estado-dono.sql").read_bytes()
    saida = subprocess.check_output(
        ["docker", "exec", "-i", "supabase-db", "psql", "-X", "-qAt",
         "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", "postgres"],
        input=sql, stderr=subprocess.DEVNULL)
    return json.loads(saida)


def conferir_cadastro_fechado(chave, porta=8000):
    conn = http.client.HTTPConnection("127.0.0.1", porta, timeout=15)
    try:
        conn.request("GET", "/auth/v1/settings", headers={"apikey": chave})
        resposta = conn.getresponse()
        if resposta.status != 200 or json.load(resposta).get("disable_signup") is not True:
            raise ValueError("O cadastro público ainda está aberto")
    finally:
        conn.close()


def cadastrar(chave, email, senha, porta=8000):
    # Sem proxy, redirecionamentos, argumentos do processo ou senha em arquivo.
    if not chave or not email or len(senha) < 12:
        raise ValueError("a senha precisa ter 12 caracteres ou mais, e o e-mail não pode ficar vazio")
    conn = http.client.HTTPConnection("127.0.0.1", porta, timeout=15)
    try:
        corpo = json.dumps({"email": email, "password": senha, "email_confirm": True})
        conn.request("POST", "/auth/v1/admin/users", corpo,
                     {"apikey": chave, "Authorization": "Bearer " + chave,
                      "Content-Type": "application/json"})
        resposta = conn.getresponse()
        if resposta.status not in (200, 201):
            raise ValueError("o Supabase recusou a criação da conta (e-mail inválido ou já usado?)")
        return conferir_id(json.load(resposta)["id"])
    finally:
        conn.close()


def ler_valor(texto, nome):
    linhas = [l.partition("=")[2] for l in texto.splitlines()
              if l.partition("=")[0].strip() == nome]
    if len(linhas) > 1:
        raise ValueError("Configuração ambígua")
    return linhas[0] if linhas else ""


def identificar(estado, fixado, indicado, criar, perguntar):
    if fixado and indicado and fixado != indicado:
        raise ValueError("Troca de dono recusada")
    if estado["vazio"]:
        if fixado or indicado:
            raise ValueError("Dono não existe no banco")
        return conferir_id(criar())
    # Um admin restante pode ser apenas um colega. Nunca deduzir o titular pela ordem.
    dono = conferir_id(fixado or indicado or perguntar())
    if dono not in estado["admins"]:
        raise ValueError("O dono não é administrador ativo e confirmado")
    return dono


def gravar(destino, texto, dono):
    valores = {CHAVE: conferir_id(dono), DIRETORIO: PASTA}
    if destino.is_symlink() or destino.read_text() != texto:
        raise ValueError("O arquivo de configuração mudou")
    for nome, valor in valores.items():
        if ler_valor(texto, nome) not in ("", valor):
            raise ValueError("Valor persistido divergente")
    linhas = [l for l in texto.splitlines() if l.partition("=")[0].strip() not in valores]
    linhas.extend(k + "=" + v for k, v in valores.items())
    with tempfile.NamedTemporaryFile(mode="w", dir=destino.parent, delete=False) as f:
        try:
            f.write("\n".join(linhas) + "\n")
            f.flush()
            os.fsync(f.fileno())
            os.replace(f.name, destino)
        finally:
            Path(f.name).unlink(missing_ok=True)


def preparar(destino, estado, criar, perguntar, indicado=""):
    if destino.is_symlink():
        raise ValueError("Arquivo inválido")
    texto = destino.read_text()
    if ler_valor(texto, DIRETORIO) not in ("", PASTA):
        raise ValueError("Diretório já configurado")
    dono = identificar(estado(), ler_valor(texto, CHAVE), indicado, criar, perguntar)
    if dono not in estado()["admins"]:
        raise ValueError("O gatilho do banco não confirmou o administrador")
    gravar(destino, texto, dono)


def principal():
    os.umask(0o077)
    destino = BASE / "app.env"
    chave = ler_valor((BASE / "supabase/.env").read_text(), "SERVICE_ROLE_KEY")
    conferir_cadastro_fechado(chave)

    def criar():
        if not sys.stdin.isatty() or any((BASE / "chatgpt").iterdir()):
            raise ValueError("É necessário console privado e cofre novo")
        email = input("E-mail para entrar na Janete (dono da instalação): ").strip()
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            senha = getpass.getpass("Senha da Janete (mínimo de 12 caracteres): ")
            if senha != getpass.getpass("Confirme a senha: "):
                raise ValueError("a confirmação ficou diferente da senha")
        return cadastrar(chave, email, senha)

    preparar(destino, consultar, criar,
             lambda: input("UUID de autenticação do dono já cadastrado (admin ativo): ").strip(),
             os.getenv(CHAVE, ""))
    print("Dono da instalação validado. O login do ChatGPT continua sob controle do dono.")


if __name__ == "__main__":
    try:
        principal()
    except ValueError as erro:
        # As mensagens de ValueError são deste script e nunca contêm senha, chave ou e-mail.
        sys.exit("Vínculo recusado: " + str(erro) + ". Rode o instalador de novo. Se a conta já "
                 "foi criada, use o UUID dela ao retomar.")
    except (Exception, KeyboardInterrupt):
        sys.exit("Vínculo recusado. Confira a conta, o UUID do administrador, o cofre e a "
                 "configuração privada. Se a conta já foi criada, use o UUID dela ao retomar.")
