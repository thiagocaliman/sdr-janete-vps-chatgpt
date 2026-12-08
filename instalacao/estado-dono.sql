-- Somente o instalador local, como supabase_admin. Nunca retorna chaves ou e-mails.
select json_build_object(
  'vazio', not exists (select 1 from public.membros) and not exists (select 1 from auth.users),
  'admins', coalesce((
    select json_agg(m.user_id)
    from public.membros m join auth.users u on u.id = m.user_id
    where m.ativo and m.papel = 'admin' and u.email_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
  ), '[]'::json)
);
