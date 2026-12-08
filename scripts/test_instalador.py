"""Testes offline. Só usam arquivos temporários. Não executar instalar.sh como root."""
import hashlib
import io
import os
from pathlib import Path
import subprocess
import sys
import tarfile
from tempfile import TemporaryDirectory
import unittest

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "instalacao"))
import dono
import empacotar

A = "11111111-1111-4111-8111-111111111111"
B = "22222222-2222-4222-8222-222222222222"
VAZIO = {"vazio": True, "admins": []}
EXISTENTE = {"vazio": False, "admins": [A, B]}


class Teste(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.pasta = Path(tmp.name).resolve()
        self.env = self.pasta / "app.env"
        self.base = "# comentário\nSIMULADA=a=b\nJANETE_MOTOR_LIGADO=nao\n"
        self.env.write_text(self.base)

    def test_criar_e_retomar(self):
        estados = iter([VAZIO, EXISTENTE])
        dono.preparar(self.env, lambda: next(estados), lambda: A, self.fail)
        gravado = self.env.read_text()
        self.assertTrue(gravado.startswith(self.base))
        self.assertIn(dono.CHAVE + "=" + A, gravado)
        self.assertIn(dono.DIRETORIO + "=" + dono.PASTA, gravado)
        self.assertEqual(self.env.stat().st_mode & 0o777, 0o600)
        dono.preparar(self.env, lambda: EXISTENTE, self.fail, self.fail)
        self.assertEqual(self.env.read_text(), gravado)

    def test_legacy_exige_identidade(self):
        dono.preparar(self.env, lambda: EXISTENTE, self.fail, lambda: B)
        self.assertIn(dono.CHAVE + "=" + B, self.env.read_text())

    def test_impede_troca_e_promocao(self):
        for env, estado, indicado in [
            (dono.CHAVE+"="+A, EXISTENTE, B),
            (dono.CHAVE+"="+A, {"vazio": False, "admins": [B]}, ""),
            (dono.CHAVE+"="+A, VAZIO, ""),
            (dono.CHAVE+"="+A+"\n"+dono.CHAVE+"="+B, EXISTENTE, ""),
            (dono.DIRETORIO+"=/outra", EXISTENTE, A),
            ("", EXISTENTE, "invalido"),
        ]:
            self.env.write_text(self.base+env)
            with self.assertRaises(ValueError):
                dono.preparar(self.env, lambda: estado, self.fail, self.fail, indicado)
            self.assertEqual(self.env.read_text(), self.base+env)

    def test_sem_gatilho_nao_grava(self):
        with self.assertRaises(ValueError):
            dono.preparar(self.env, lambda: VAZIO, lambda: A, self.fail)
        self.assertEqual(self.env.read_text(), self.base)

    def test_recusa_link(self):
        link = self.pasta/"atalho"
        link.symlink_to(self.env)
        with self.assertRaises(ValueError):
            dono.preparar(link, lambda: EXISTENTE, self.fail, self.fail, A)

    def test_pacote_recusa_segredos_e_links(self):
        for nome, tipo, conteudo in [("src/.env",tarfile.REGTYPE,b""),
                                     ("src/cofre.enc",tarfile.REGTYPE,b""),
                                     ("../fora",tarfile.REGTYPE,b""),
                                     ("src/link",tarfile.SYMTYPE,b""),
                                     ("src/x.ts",tarfile.REGTYPE,b"sk-"+b"A"*46)]:
            dados = io.BytesIO()
            with tarfile.open(fileobj=dados,mode="w") as t:
                for arq in empacotar.OBRIGATORIOS:
                    t.addfile(tarfile.TarInfo(arq))
                item = tarfile.TarInfo(nome)
                item.type = tipo
                item.size = len(conteudo)
                t.addfile(item, io.BytesIO(conteudo))
            with self.assertRaises(ValueError):
                empacotar.validar(dados.getvalue())

    def test_verificacao_local(self):
        pacote = self.pasta/"janete.tar.gz"
        with tarfile.open(pacote, "w:gz") as t:
            t.addfile(tarfile.TarInfo("exemplo"))
        resumo = hashlib.sha256(pacote.read_bytes()).hexdigest()
        script = self.pasta/"instalar.sh"
        modelo = (RAIZ/"instalacao/instalar.sh").read_text()
        script.write_text(modelo.replace("@COMMIT_JANETE@", "c"*40).replace("@DIGEST_JANETE@", resumo))
        def verificar(**env):
            return subprocess.run(["bash",str(script),"--verificar"],capture_output=True,
                                  env={"PATH":os.environ["PATH"],**env}).returncode
        self.assertEqual(verificar(), 0)
        self.assertNotEqual(verificar(JANETE_REPO_BRANCH="main"), 0)
        pacote.write_bytes(b"adulterado")
        self.assertNotEqual(verificar(), 0)
        pacote.unlink()
        self.assertNotEqual(verificar(), 0)

    def test_backup_com_cofre_e_restauracao(self):
        # O dump é fictício. O cofre, sua trava, a cópia e a restauração usam o código real.
        cofre = self.pasta/"chatgpt"
        cofre.mkdir(mode=0o700)
        (self.pasta/"backups").mkdir()
        (self.pasta/"supabase/volumes/storage").mkdir(parents=True)
        env = {"PATH":str(self.pasta)+":"+os.environ["PATH"], "JANETE_CHATGPT_DIR":str(cofre),
               "TESTE":str(self.pasta), "HOME":str(self.pasta)}
        def rodar(*cmd):
            return subprocess.run(cmd, cwd=RAIZ, env=env, capture_output=True)
        self.assertEqual(rodar("bun","--no-env-file","scripts/chatgpt-credenciais.ts",
                               "preparar-host").returncode, 0)
        # Traduz somente o transporte de contêiner para o processo local de teste.
        docker = self.pasta/"docker"
        docker.write_text("""#!/bin/sh
set -eu
if [ "$1" = exec ]; then
  echo '-- PostgreSQL database cluster dump complete'
  exit 0
fi
for arg in "$@"; do case "$arg" in
  *:/saida) saida=\x24{arg%:/saida} ;;
esac; done
exec bun --no-env-file scripts/chatgpt-cofre.ts backup "$TESTE/chatgpt" "$saida/chatgpt"
""")
        docker.chmod(0o700)
        texto = (RAIZ/"instalacao/backup.sh").read_text()
        texto = texto.replace("/opt/janete", str(self.pasta)).replace("opt/janete/",str(self.pasta).lstrip("/")+"/")
        texto = texto.replace("etc/nginx/sites-available/janete.conf","inexistente-no-ensaio")
        arquivo = self.pasta/"backup.sh"
        arquivo.write_text(texto)
        self.assertEqual(rodar("sh",str(arquivo)).returncode, 0)
        arquivo_tar, = (self.pasta/"backups").glob("*.tar")
        self.assertEqual(arquivo_tar.stat().st_mode & 0o077, 0)
        salvo = self.pasta/"salvo"
        salvo.mkdir(mode=0o700)
        with tarfile.open(arquivo_tar) as t:
            for nome in ("chave","cofre.enc","backup.json"):
                (salvo/nome).write_bytes(t.extractfile("chatgpt/"+nome).read())
                (salvo/nome).chmod(0o600)
            self.assertNotIn("chatgpt/.lock", t.getnames())
        restaurado = self.pasta/"restaurado"
        self.assertEqual(rodar("bun","--no-env-file","scripts/chatgpt-cofre.ts","restaurar",
                               str(salvo),str(restaurado)).returncode, 0)
        self.assertTrue((cofre/"cofre.enc").read_bytes()==(restaurado/"cofre.enc").read_bytes())
        (cofre/"cofre.enc").write_bytes(b"corrompido")
        self.assertNotEqual(rodar("sh",str(arquivo)).returncode, 0)
        self.assertEqual(list((self.pasta/"backups").glob("*.tar")), [arquivo_tar])

    def trocar(self, anterior, falha):
        # Simula somente Docker e a sondagem HTTP. As trocas de arquivos são reais.
        self.env.write_text(self.base)
        if anterior:
            (self.pasta/"app-atual").mkdir()
            (self.pasta/"app-atual/versao").write_text("anterior")
            (self.pasta/"codigo").mkdir()
        (self.pasta/"tmp/codigo/.output").mkdir(parents=True)
        (self.pasta/"tmp/codigo/.output/versao").write_text("nova")
        (self.pasta/"chatgpt").mkdir()
        (self.pasta/"chatgpt/sentinela").write_text("preservar")
        script = r'''
set -eu
BASE="$1"; TRABALHO="$1/tmp"; COD="$TRABALHO/codigo"; NODE_IMG=teste
falha(){ exit 77; }
docker(){
  if [ "$1" = run ]; then
    case "$*" in *"$BASE/chatgpt:/var/lib/janete/chatgpt"*) ;; *) exit 99;; esac
  fi
  return 0
}
sleep(){ :; }
curl(){ [ "$RECUSAR" = "0" ] || [ "$(cat "$BASE/app-atual/versao")" = anterior ]; }
. "$2"
'''
        resultado = subprocess.run(["bash","-c",script,"ensaio",str(self.pasta),
                                     str(RAIZ/"instalacao/ativar.sh")],
                                    env={"PATH":os.environ["PATH"],"RECUSAR":str(int(falha))})
        self.assertEqual(resultado.returncode, 77 if falha else 0)
        self.assertEqual((self.pasta/"app-atual/versao").read_text(), "anterior" if falha else "nova")
        self.assertEqual((self.pasta/"chatgpt/sentinela").read_text(), "preservar")
        self.assertEqual(self.env.read_text(), self.base)

    def test_instalacao(self):
        self.trocar(False, False)

    def test_atualizacao(self):
        self.trocar(True, False)
        self.assertEqual((self.pasta/"app-anterior/versao").read_text(), "anterior")

    def test_retorno_por_falha(self):
        self.trocar(True, True)


if __name__ == "__main__":
    unittest.main()
