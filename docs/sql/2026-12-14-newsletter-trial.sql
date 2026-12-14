-- UK Viral Radar - 14 Dec 2026
-- Tables for: weekly newsletter sign-ups, the 7-day free trial (no card) and
-- the request counter used to rate-limit the public forms.
-- All three are reachable only by the server (service role): Row Level Security
-- is on with no policies, and the browser roles have no rights at all.

create extension if not exists citext;

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique check (char_length(email) between 6 and 254),
  source text check (char_length(source) <= 50),
  consent_text text not null,
  consent_at timestamptz not null default now(),
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.newsletter_subscribers enable row level security;
revoke all on public.newsletter_subscribers from anon, authenticated;

create table if not exists public.trials (
  user_id uuid primary key references auth.users (id) on delete cascade,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null
);
alter table public.trials enable row level security;
revoke all on public.trials from anon, authenticated;

create table if not exists public.api_hits (
  id bigint generated always as identity primary key,
  bucket text not null check (char_length(bucket) <= 30),
  ip_hash text not null check (char_length(ip_hash) <= 64),
  created_at timestamptz not null default now()
);
create index if not exists api_hits_lookup on public.api_hits (bucket, ip_hash, created_at);
alter table public.api_hits enable row level security;
revoke all on public.api_hits from anon, authenticated;
