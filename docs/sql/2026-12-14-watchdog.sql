-- Run in Supabase on 14 Dec 2026 (already applied).
-- 1) One unchangeable copy of each day's scores, for the track record.
create table if not exists public.score_history (
  product_name text not null,
  day date not null,
  viral_score integer,
  search_growth numeric,
  youtube_growth numeric,
  wiki_growth numeric,
  ebay_listing_count integer,
  created_at timestamptz not null default now(),
  primary key (product_name, day)
);
alter table public.score_history enable row level security;
revoke all on public.score_history from anon, authenticated;

-- 2) Read-only snapshot of access rules for the watchdog (service role only).
create or replace function public.audit_snapshot() returns jsonb
language sql security definer set search_path = '' as $fn$
  select jsonb_build_object(
    'policies', (select coalesce(jsonb_agg(jsonb_build_object('t', tablename, 'n', policyname, 'c', cmd, 'r', roles::text, 'q', coalesce(qual, ''), 'w', coalesce(with_check, '')) order by tablename, policyname), '[]'::jsonb) from pg_catalog.pg_policies where schemaname = 'public'),
    'grants', (select coalesce(jsonb_agg(jsonb_build_object('t', table_name, 'g', grantee, 'p', privilege_type) order by table_name, grantee, privilege_type), '[]'::jsonb) from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated')),
    'rls_off', (select coalesce(jsonb_agg(c.relname order by c.relname), '[]'::jsonb) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity)
  )
$fn$;
revoke all on function public.audit_snapshot() from public, anon, authenticated;
grant execute on function public.audit_snapshot() to service_role;
