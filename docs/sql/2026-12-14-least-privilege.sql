-- Run in Supabase on 14 Dec 2026 (already applied), on a database-security review.
-- Browser roles keep only what the site reads through a policy. RLS does not
-- cover TRUNCATE, REFERENCES or TRIGGER, so those grants were pure liability.
-- New tables no longer receive these grants automatically: a table the site
-- must read through anon/authenticated needs an explicit GRANT.
begin;
revoke all on table
  public.contact_submissions,
  public.ebay_unique_seller_count,
  public.daily_insights,
  public.profiles
from anon, authenticated;
grant select on table public.daily_insights to anon, authenticated;
grant select on table public.profiles to authenticated;
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
commit;

-- Rollback, if ever needed:
-- grant all on public.contact_submissions, public.daily_insights, public.ebay_unique_seller_count to anon, authenticated;
-- grant select, references, trigger, truncate on public.profiles to anon, authenticated;
-- alter default privileges for role postgres in schema public grant all on tables to anon, authenticated;
