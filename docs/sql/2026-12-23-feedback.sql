-- Private feedback box (23 Dec 2026). Rows are written only by the server
-- route /api/feedback with the service role. Nothing here is ever public.
-- No IP address and no account id is stored with a row.
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  page text not null check (char_length(page) <= 60),
  rating smallint not null check (rating between 1 and 3),
  comment text check (char_length(comment) <= 500),
  email text check (char_length(email) <= 254),
  signed_in boolean not null default false,
  status text not null default 'new' check (status in ('new', 'read', 'spam'))
);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
create index if not exists feedback_created_at_idx on public.feedback (created_at);

-- Retention: feedback older than 24 months is deleted every Sunday.
select cron.schedule('uvr-feedback-retention', '17 4 * * 0',
  $job$delete from public.feedback where created_at < now() - interval '24 months'$job$)
