-- Run in Supabase on 14 Dec 2026 (already applied).
-- Daily totals only: no cookie, no IP address, no user id in page_events.
create table if not exists public.page_events (
  day date not null,
  event text not null,
  path text not null,
  referrer text not null default '',
  signed_in boolean not null default false,
  count integer not null default 0,
  primary key (day, event, path, referrer, signed_in)
);
alter table public.page_events enable row level security;
revoke all on public.page_events from anon, authenticated;

create or replace function public.bump_page_event(p_event text, p_path text, p_referrer text, p_signed_in boolean)
returns void language sql security definer set search_path = '' as $fn$
  insert into public.page_events (day, event, path, referrer, signed_in, count)
  values ((now() at time zone 'utc')::date, left(p_event, 40), left(p_path, 100), left(p_referrer, 60), p_signed_in, 1)
  on conflict (day, event, path, referrer, signed_in)
  do update set count = public.page_events.count + 1
$fn$;
revoke all on function public.bump_page_event(text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.bump_page_event(text, text, text, boolean) to service_role;

-- Which days a signed-in account opened the rankings page.
create table if not exists public.account_events (
  user_id uuid not null,
  event text not null,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, event, day)
);
alter table public.account_events enable row level security;
revoke all on public.account_events from anon, authenticated;
