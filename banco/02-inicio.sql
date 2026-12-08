-- AI PRO Janete: o que o banco precisa além da estrutura, aplicado pelo instalador depois do
-- banco/01-estrutura.sql (como supabase_admin). Pode rodar de novo sem duplicar nada.

-- 1. Extensões: pg_net (o banco chama o motor do app) e pg_cron (o relógio de manutenção).
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- 2. O lugar das mídias (áudios, imagens e documentos das conversas), privado.
insert into storage.buckets (id, name, public)
values ('midias', 'midias', false)
on conflict (id) do nothing;

-- 3. Quem pode ler e gravar as mídias: só membros da equipe, e só na pasta de uma conversa.
drop policy if exists midias_membro_le on storage.objects;
create policy midias_membro_le on storage.objects as permissive for select to authenticated
  using ((bucket_id = 'midias'::text) and (select public.eh_membro() as eh_membro));

drop policy if exists midias_membro_grava on storage.objects;
create policy midias_membro_grava on storage.objects as permissive for insert to authenticated
  with check (
    (bucket_id = 'midias'::text)
    and (select public.eh_membro() as eh_membro)
    and (coalesce(array_length(storage.foldername(name), 1), 0) = 1)
    and (storage.filename(name) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::text)
    and (exists (select 1 from public.conversas c where (c.id)::text = (storage.foldername(objects.name))[1]))
  );

-- 4. Dados iniciais (etapas do funil, configuração, preços), o gatilho que faz da 1ª conta a
-- dona do app, as tabelas do tempo real e o relógio: tudo pela função do próprio banco.
select public.preparar_copia();

-- 5. Preço da voz eleven_v4 (a voz padrão das respostas em áudio).
insert into public.ia_precos (provedor, modelo, vigente_desde, a_partir_de_tokens, por_mil_caracteres, fonte)
select 'elevenlabs', 'eleven_v4', current_date, 0, 0.08, 'https://elevenlabs.io/pricing/api'
where not exists (select 1 from public.ia_precos where provedor = 'elevenlabs' and modelo = 'eleven_v4');

-- 6. Somente o servidor autenticado pode atestar a saúde do plano da instalação.
-- A função antiga é mantida para compatibilidade de esquema, sem acesso público.
revoke execute on function public.concluir_onboarding() from public, anon, authenticated;
create or replace function public.concluir_onboarding_verificado(p_usuario uuid, p_plano boolean)
returns timestamptz language plpgsql security invoker set search_path = '' as $$
declare
  v_em timestamptz;
begin
  perform 1 from public.membros
    where user_id = p_usuario and ativo and papel = 'admin' for share;
  if not found then raise exception 'sem_acesso'; end if;
  select onboarding_concluido_em into v_em from public.configuracao where id = 1 for update;
  if v_em is not null then return v_em; end if;
  perform 1 from public.conexoes
    where ativa and status <> 'desconectada' and btrim(nome) <> '' for share;
  if not found then raise exception 'sem_conexao_ativa'; end if;
  if p_plano is not true then
    perform 1 from public.ia_chaves
      where finalidade = 'resposta' and status = 'ativa' and chave_cifrada is not null
        and btrim(modelo) <> '' for share;
    if not found then raise exception 'sem_permissao'; end if;
  end if;
  insert into public.configuracao as cf (id, onboarding_concluido_em)
    values (1, now()) on conflict (id) do update
    set onboarding_concluido_em = coalesce(cf.onboarding_concluido_em, excluded.onboarding_concluido_em)
    returning onboarding_concluido_em into v_em;
  return v_em;
end;
$$;
revoke all on function public.concluir_onboarding_verificado(uuid, boolean) from public, anon, authenticated;
grant execute on function public.concluir_onboarding_verificado(uuid, boolean) to service_role;

-- 7. Acesso ao motor e credenciais é exclusivo do servidor.
-- O dump herdado concede SELECT de tabela além dos grants por coluna.
revoke select on public.conexoes, public.ia_chaves from public, anon, authenticated;
revoke select (parametros) on public.conexoes from public, anon, authenticated;
revoke select (workspace_id) on public.ia_chaves from public, anon, authenticated;
grant select (id, nome, gateway, status, ativa, oficial, id_externo, ultimo_erro, criado_em, atualizado_em)
  on public.conexoes to authenticated;
grant select (id, finalidade, provedor, modelo, status, ultimos4, ultimo_erro, validada_em, atualizada_em, atualizada_por)
  on public.ia_chaves to authenticated;
revoke all on public.motor from public, anon, authenticated;
revoke execute on function public.acordar_motor(p_renovar boolean) from public, anon, authenticated;
revoke execute on function public.atualizar_status(p_conexao uuid, p_id text, p_status public.mensagem_status, p_momento timestamp with time zone) from public, anon, authenticated;
revoke execute on function public.concluir_envio(p_msg uuid, p_id_externo text, p_id_gateway text) from public, anon, authenticated;
revoke execute on function public.concluir_midia(p_msg uuid, p_caminho text, p_mime text, p_tamanho bigint, p_ok boolean) from public, anon, authenticated;
revoke execute on function public.concluir_rodada(p_rodada uuid, p_respostas jsonb, p_ferramentas jsonb, p_passos integer) from public, anon, authenticated;
revoke execute on function public.desistir_midia(p_msg uuid, p_erro text) from public, anon, authenticated;
revoke execute on function public.falhar_envio(p_msg uuid, p_erro text, p_definitivo boolean) from public, anon, authenticated;
revoke execute on function public.falhar_evento(p_id bigint, p_erro text) from public, anon, authenticated;
revoke execute on function public.falhar_rodada(p_rodada uuid, p_motivo public.motivo_humano, p_passageiro boolean) from public, anon, authenticated;
revoke execute on function public.janete_atualizar_contato(p_rodada uuid, p_campos jsonb) from public, anon, authenticated;
revoke execute on function public.janete_mover_etapa(p_rodada uuid, p_etapa uuid) from public, anon, authenticated;
revoke execute on function public.janete_passar_para_humano(p_rodada uuid) from public, anon, authenticated;
revoke execute on function public.manutencao_janete() from public, anon, authenticated;
revoke execute on function public.motor_confere(p_chave text) from public, anon, authenticated;
revoke execute on function public.motor_endereco(p_url text) from public, anon, authenticated;
revoke execute on function public.pegar_envios(p_limite integer) from public, anon, authenticated;
revoke execute on function public.pegar_eventos_pendentes(p_limite integer) from public, anon, authenticated;
revoke execute on function public.pegar_midias(p_limite integer) from public, anon, authenticated;
revoke execute on function public.pegar_rodadas(p_limite integer) from public, anon, authenticated;
revoke execute on function public.preparar_copia() from public, anon, authenticated;
revoke execute on function public.registrar_entrada(p_conexao uuid, p_ids jsonb, p_nome_whatsapp text, p_msg jsonb) from public, anon, authenticated;
revoke execute on function public.registrar_saida_celular(p_conexao uuid, p_ids jsonb, p_msg jsonb) from public, anon, authenticated;
revoke execute on function public.rodada_rodando(p_rodada uuid) from public, anon, authenticated;
revoke execute on function public.contato_por_ids(uuid, jsonb, text) from public, anon, authenticated;
revoke execute on function public.conversa_do_contato(uuid, uuid) from public, anon, authenticated;
