import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

// Sem porta, URL de conexão ou volume. Só os contratos externos necessários ao DDL
// são simulados. As tabelas, políticas, gatilhos e funções da Janete vêm do instalador.
export async function bancoChatGPTLocal() {
  const db = new PGlite({ extensions: { pgcrypto } });
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create role supabase_admin;
      create schema auth;
      create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
      $$;
      grant usage on schema auth to anon, authenticated, service_role;
      create schema extensions;
      create extension pgcrypto with schema extensions;
      create publication supabase_realtime;
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean);
      create table storage.objects (bucket_id text, name text);
      create function storage.foldername(text) returns text[] language sql as $$ select null::text[] $$;
      create function storage.filename(text) returns text language sql as $$ select null::text $$;
      create schema cron;
    `);
    await db.exec(await readFile("banco/01-estrutura.sql", "utf8"));
    await db.exec("set search_path to public; set row_security to on");
    // PGlite não dispõe dos serviços externos pg_net e pg_cron. preparar_copia()
    // aceita a ausência do agendador e inicializa normalmente os dados e o gatilho.
    const inicio = await readFile("banco/02-inicio.sql", "utf8");
    await db.exec(inicio.replace(/^create extension if not exists (pg_net|pg_cron) .*;$/gim, ""));
    return db;
  } catch (erro) {
    await db.close();
    throw erro;
  }
}
