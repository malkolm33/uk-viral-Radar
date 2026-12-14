-- UK Viral Radar - 14 Dec 2026
-- One row per newsletter sent. The primary key (the date) stops the same
-- issue being emailed twice. Server-only, like the other newsletter tables.
create table if not exists public.newsletter_issues (
  issue_key text primary key check (char_length(issue_key) <= 20),
  subject text not null,
  recipients integer,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.newsletter_issues enable row level security;
revoke all on public.newsletter_issues from anon, authenticated;
