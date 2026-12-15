-- Run in Supabase on 15 Dec 2026, on a DevOps review.
-- Why: GitHub started this repository's scheduled workflows 9 to 20 hours late
-- and skipped some. The database's own scheduler now starts them on time by
-- calling GitHub's "run workflow" API.
--
-- The GitHub token is NOT in this file. The owner pastes it once into
-- Supabase Dashboard > Vault as a secret named  github_dispatch_token
-- (fine-grained token, this one repository only, permission "Actions: Read and
-- write", nothing else). When it expires, create a new one and update the
-- Vault secret - no code change is needed.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Not in the "public" schema, so it is not reachable through the site's API.
create schema if not exists internal;
revoke all on schema internal from public, anon, authenticated;

create or replace function internal.run_github_workflow(workflow_file text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  token text;
  request_id bigint;
begin
  -- Only these workflows may be started from here.
  if workflow_file not in ('update-product-data.yml', 'watchdog.yml', 'sentinel.yml') then
    raise exception 'workflow not allowed: %', workflow_file;
  end if;
  select decrypted_secret into token from vault.decrypted_secrets where name = 'github_dispatch_token' limit 1;
  if token is null or length(token) < 20 then
    raise exception 'github_dispatch_token is missing from Vault';
  end if;
  select net.http_post(
    url := 'https://api.github.com/repos/malkolm33/uk-viral-Radar/actions/workflows/' || workflow_file || '/dispatches',
    body := jsonb_build_object('ref', 'main'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'ukviralradar-scheduler',
      'Content-Type', 'application/json'
    ),
    timeout_milliseconds := 15000
  ) into request_id;
  return request_id;
end;
$fn$;
revoke all on function internal.run_github_workflow(text) from public, anon, authenticated;

-- Times are UTC. unschedule-then-schedule keeps this file safe to run again.
select cron.unschedule(jobname) from cron.job where jobname in ('uvr-daily-data', 'uvr-watchdog', 'uvr-sentinel');
-- Daily data: 08:10, just after YouTube's quota resets at 08:00.
select cron.schedule('uvr-daily-data', '10 8 * * *', $$select internal.run_github_workflow('update-product-data.yml')$$);
-- Watchdog: 09:30 catches a data run that did not happen (data older than 26 h),
-- then twice more through the day.
select cron.schedule('uvr-watchdog', '30 9,15,21 * * *', $$select internal.run_github_workflow('watchdog.yml')$$);
-- Daily Sentinel (site, sitemap, robots, certificate).
select cron.schedule('uvr-sentinel', '17 5 * * *', $$select internal.run_github_workflow('sentinel.yml')$$);

-- To see whether the calls went through (204 = accepted by GitHub):
--   select id, status_code, created from net._http_response order by created desc limit 10;
--   select jobname, status, start_time from cron.job_run_details d join cron.job j using (jobid) order by start_time desc limit 10;
