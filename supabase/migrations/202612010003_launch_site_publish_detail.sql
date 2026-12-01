-- A publish records the SHA-256 of every file it commits, so "live" can be told from the public site itself,
-- including a publish that carries only the figures registry.
alter table public.publish_jobs add column if not exists detail jsonb not null default '{}'::jsonb;
