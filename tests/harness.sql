-- ===========================================================================
-- A minimal stand-in for the parts of a Supabase database that the migrations
-- depend on: the auth schema, the three client roles, auth.uid(), and the
-- realtime publication. Lets the whole schema be applied and exercised against
-- a plain Postgres container.
-- ===========================================================================
create extension if not exists pgcrypto;

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

grant usage on schema public to anon, authenticated, service_role;

create schema if not exists auth;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  created_at timestamptz not null default now()
);

create table auth.identities (
  id uuid primary key,
  user_id uuid references auth.users (id) on delete cascade,
  provider_id text,
  provider text,
  identity_data jsonb,
  last_sign_in_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);

-- Mirrors Supabase: reads the subject out of the request's JWT claims. Tests
-- set request.jwt.claim.sub to act as a given user.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

create publication supabase_realtime;
