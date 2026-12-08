# Trecho compartilhado com o ensaio de troca local. Carregado pelo instalador após a migração.
# O cofre e app.env ficam fora da árvore trocada a cada atualização.
declare -F falha >/dev/null && [ -n "${BASE:-}" ] && [ -n "${TRABALHO:-}" ] &&
  [ "${COD:-}" = "$TRABALHO/codigo" ] && [ -d "$COD/.output" ] || exit 1
iniciar_app() {
  CRIADO=0
  docker run -d --name janete-app --restart unless-stopped --network host --user 0:0 \
    --cap-drop ALL --security-opt no-new-privileges --read-only --tmpfs /tmp:rw,nosuid,nodev \
    --env-file "$BASE/app.env" -v "$BASE/app-atual:/srv:ro" \
    -v "$BASE/chatgpt:/var/lib/janete/chatgpt" -w /srv "$NODE_IMG" node server/index.mjs >/dev/null || return 1
  CRIADO=1
  for i in $(seq 1 30); do
    curl --noproxy '*' -fs -o /dev/null http://127.0.0.1:3010/entrar && return 0
    sleep 2
  done
  return 1
}
ANTERIOR=0
if [ -d "$BASE/app-atual" ]; then
  ANTERIOR=1
  docker stop -t 60 janete-app >/dev/null || falha "não foi possível parar o app atual com segurança."
  docker rm janete-app >/dev/null
  [ ! -d "$BASE/app-anterior" ] || mv "$BASE/app-anterior" "$TRABALHO/antigo"
  mv "$BASE/app-atual" "$BASE/app-anterior"
fi
mv "$COD/.output" "$BASE/app-atual"
if ! iniciar_app; then
  if [ "$CRIADO" = "1" ]; then docker rm -f janete-app >/dev/null 2>&1 || true; fi
  mv "$BASE/app-atual" "$TRABALHO/falhou"
  if [ "$ANTERIOR" = "1" ]; then
    mv "$BASE/app-anterior" "$BASE/app-atual"
    iniciar_app || falha "o app anterior também não respondeu. Consulte o backup privado."
    falha "a versão nova não respondeu. O app anterior foi religado. Confira o banco e o backup."
  fi
  falha "o app não respondeu. Confira os logs privados."
fi
if [ -d "$BASE/codigo" ]; then
  [ ! -d "$BASE/codigo-anterior" ] || mv "$BASE/codigo-anterior" "$TRABALHO/codigo-antigo"
  mv "$BASE/codigo" "$BASE/codigo-anterior"
fi
mv "$COD" "$BASE/codigo"
COD="$BASE/codigo"
