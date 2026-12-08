-- Faz parte da mesma transação de 01/02. Um banco parcial não libera a troca do app.
do $$
begin
  if not exists (select 1 from public.configuracao where id = 1)
     or not exists (select 1 from public.motor where id is true and preparada_em is not null)
     or (select count(*) from cron.job where jobname = 'janete-relogio' and active
         and database = current_database() and command = 'select public.manutencao_janete()') <> 1
  then raise exception 'instalacao_incompleta'; end if;

  if has_function_privilege('anon', 'public.pegar_rodadas(integer)', 'execute')
     or has_function_privilege('authenticated', 'public.concluir_onboarding()', 'execute')
     or has_function_privilege('authenticated', 'public.concluir_onboarding_verificado(uuid,boolean)', 'execute')
     or not has_function_privilege('service_role', 'public.concluir_onboarding_verificado(uuid,boolean)', 'execute')
     or has_column_privilege('authenticated','public.conexoes','segredos','select')
     or has_column_privilege('authenticated','public.ia_chaves','chave_cifrada','select')
  then raise exception 'permissoes_invalidas'; end if;
end;
$$;
notify pgrst, 'reload schema';
