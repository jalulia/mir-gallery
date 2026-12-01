-- Mindgut launch site: Workroom drafts, revisions, figures, media, downloads, the waitlist and three analytics events.
-- Leaves the review inbox alone: nothing here touches gallery_proposals, gallery_review_history, the gallery-review
-- bucket or the gallery-feedback function.
-- Apply with the Supabase CLI under the owner's login. Then seed the owner once:
--   select public.launch_seed_owner('<owner address at impossibleoutcomes.co>', '<name>');

create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------- people

create table public.editors (
  email text primary key check (email = lower(email)),
  name text,
  role text not null default 'editor' check (role in ('owner', 'editor')),
  active boolean not null default true,
  reviewer boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create or replace function public.launch_email() returns text
language sql stable set search_path = '' as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

create or replace function public.launch_is_service() returns boolean
language sql stable set search_path = '' as $$
  -- the service key through the API, or a direct database session (migrations, the SQL editor), which carries no request claims
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or (nullif(current_setting('request.jwt.claims', true), '') is null and nullif(current_setting('request.jwt.claim.role', true), '') is null);
$$;

create or replace function public.launch_is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.editors e where e.email = public.launch_email() and e.active);
$$;

create or replace function public.launch_is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.editors e where e.email = public.launch_email() and e.active and e.role = 'owner');
$$;

create or replace function public.launch_is_reviewer() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.editors e where e.email = public.launch_email() and e.active and (e.role = 'owner' or e.reviewer));
$$;

-- Only company accounts become users at all. Enable in Auth > Hooks > Before User Created (Postgres function).
create or replace function public.launch_hook_before_user_created(event jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  email text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if split_part(email, '@', 2) = 'impossibleoutcomes.co' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('message', 'Use your impossibleoutcomes.co Google account.', 'http_code', 403));
end;
$$;
grant execute on function public.launch_hook_before_user_created(jsonb) to supabase_auth_admin;
revoke execute on function public.launch_hook_before_user_created(jsonb) from authenticated, anon, public;

-- Belt and braces: a company account's first sign-in makes its editors row. Anyone else gets no row, so every policy
-- below refuses them. This trigger never raises, so it cannot break another sign-in flow in a shared project.
create or replace function public.launch_provision_editor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not null and split_part(lower(new.email), '@', 2) = 'impossibleoutcomes.co' then
    insert into public.editors (email, name)
    values (lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'))
    on conflict (email) do nothing;
  end if;
  return new;
exception when others then
  return new;
end;
$$;
create trigger launch_provision_editor after insert on auth.users
  for each row execute function public.launch_provision_editor();

create or replace function public.launch_seed_owner(owner_email text, owner_name text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.launch_is_service() then raise exception 'Only the database owner can seed the owner.'; end if;
  insert into public.editors (email, name, role) values (lower(owner_email), owner_name, 'owner')
  on conflict (email) do update set role = 'owner', active = true, name = coalesce(excluded.name, public.editors.name);
end;
$$;
revoke execute on function public.launch_seed_owner(text, text) from public, anon, authenticated;

create or replace function public.launch_touch() returns void
language sql security definer set search_path = '' as $$
  update public.editors set last_seen_at = now() where email = public.launch_email() and active;
$$;

-- ---------------------------------------------------------------- activity (append-only)

create table public.activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  document_id text,
  detail jsonb not null default '{}'::jsonb
);

create or replace function public.launch_log(action text, document_id text default null, detail jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.launch_is_editor() or public.launch_is_service()) then raise exception 'Not an editor.'; end if;
  insert into public.activity (actor, action, document_id, detail)
  values (coalesce(nullif(public.launch_email(), ''), 'system'), action, document_id, coalesce(detail, '{}'::jsonb));
end;
$$;

create or replace function public.launch_no_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only: rows cannot be changed or removed.', tg_table_name using errcode = '42501';
end;
$$;

create trigger activity_append_only before update or delete on public.activity
  for each row execute function public.launch_no_change();

-- ---------------------------------------------------------------- documents, revisions

create table public.documents (
  id text primary key,
  type text not null,
  slug text,
  title text,
  draft jsonb not null default '{}'::jsonb,
  draft_version integer not null default 1,
  draft_updated_by text,
  draft_updated_at timestamptz,
  published jsonb,
  published_revision integer,
  published_at timestamptz,
  published_by text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  updated_at timestamptz not null default now()
);

-- A save names the version it started from. If someone else saved first, the versions no longer match and the
-- save is refused, so the Workroom can show both values. Only the publish function writes the published columns.
create or replace function public.launch_documents_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and not public.launch_is_service() then
    if new.published is distinct from old.published or new.published_revision is distinct from old.published_revision
       or new.published_at is distinct from old.published_at or new.published_by is distinct from old.published_by then
      raise exception 'Only Publish changes what is live.' using errcode = '42501';
    end if;
    if new.status = 'published' and old.status is distinct from 'published' then
      raise exception 'Only Publish changes what is live.' using errcode = '42501';
    end if;
    if new.draft is distinct from old.draft then
      if new.draft_version <> old.draft_version + 1 then
        raise exception 'conflict: this document was saved by % at version %.', coalesce(old.draft_updated_by, 'someone'), old.draft_version using errcode = '40001';
      end if;
      new.draft_updated_by := public.launch_email();
      new.draft_updated_at := now();
    end if;
  elsif tg_op = 'INSERT' and not public.launch_is_service() then
    new.published := null; new.published_revision := null; new.published_at := null; new.published_by := null;
    new.status := 'draft'; new.draft_version := 1;
    new.draft_updated_by := public.launch_email(); new.draft_updated_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger documents_guard before insert or update on public.documents
  for each row execute function public.launch_documents_guard();

create table public.revisions (
  id bigint generated always as identity primary key,
  document_id text not null references public.documents (id),
  n integer not null,
  data jsonb not null,
  sha256 text not null,
  note text not null check (length(trim(note)) > 0),
  published_by text not null,
  published_at timestamptz not null default now(),
  commit_sha text,
  unique (document_id, n)
);
create trigger revisions_append_only before update or delete on public.revisions
  for each row execute function public.launch_no_change();

create table public.publish_jobs (
  id uuid primary key default gen_random_uuid(),
  document_ids text[] not null,
  note text not null,
  status text not null default 'queued' check (status in ('queued', 'committed', 'building', 'live', 'failed')),
  commit_sha text,
  run_id bigint,
  error text,
  actor text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- figures

create table public.figures (
  key text primary key check (key ~ '^[a-z0-9_]+(\.[a-z0-9_]+)*$'),
  label text not null,
  value numeric,
  display text not null,
  unit text,
  split text,
  metric text,
  reader_model text,
  n_correct integer,
  n_total integer,
  source text not null,
  locator text not null,
  status text not null default 'unverified' check (status in ('unverified', 'verified', 'retired')),
  verified_by text,
  verified_at timestamptz,
  details_pending text[] not null default '{}',
  notes text,
  updated_at timestamptz not null default now()
);

create table public.figure_history (
  id bigint generated always as identity primary key,
  key text not null,
  before jsonb,
  after jsonb,
  actor text not null,
  at timestamptz not null default now()
);
create trigger figure_history_append_only before update or delete on public.figure_history
  for each row execute function public.launch_no_change();

-- Only an owner verifies. Changing a verified figure's value, display or source sends it back to unverified
-- unless an owner made the change.
create or replace function public.launch_figures_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  privileged boolean := public.launch_is_owner() or public.launch_is_service();
begin
  if tg_op = 'INSERT' then
    if new.status = 'verified' and not privileged then raise exception 'Only an owner can verify a figure.' using errcode = '42501'; end if;
  else
    if new.status = 'verified' and old.status is distinct from 'verified' and not privileged then
      raise exception 'Only an owner can verify a figure.' using errcode = '42501';
    end if;
    if old.status = 'verified' and new.status = 'verified' and not privileged
       and (new.value is distinct from old.value or new.display is distinct from old.display or new.source is distinct from old.source or new.locator is distinct from old.locator) then
      new.status := 'unverified'; new.verified_by := null; new.verified_at := null;
    end if;
  end if;
  if new.status = 'verified' and (tg_op = 'INSERT' or old.status is distinct from 'verified') then
    new.verified_by := coalesce(nullif(public.launch_email(), ''), new.verified_by, 'system');
    new.verified_at := coalesce(new.verified_at, now());
  end if;
  new.updated_at := now();
  insert into public.figure_history (key, before, after, actor)
  values (new.key, case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new), coalesce(nullif(public.launch_email(), ''), 'system'));
  return new;
end;
$$;
create trigger figures_guard before insert or update on public.figures
  for each row execute function public.launch_figures_guard();

-- ---------------------------------------------------------------- media, downloads

create table public.media (
  id uuid primary key default gen_random_uuid(),
  path text not null,
  alt text,
  caption text,
  credit text,
  focal jsonb not null default '{"x": 0.5, "y": 0.5}'::jsonb,
  variants jsonb not null default '{}'::jsonb,
  width integer,
  height integer,
  sha256 text,
  archived boolean not null default false,
  reviewed boolean not null default false,
  reviewed_by text,
  reviewed_at timestamptz,
  uploaded_by text,
  created_at timestamptz not null default now()
);

-- The patent scrub: only an owner or a named reviewer marks an image reviewed.
create or replace function public.launch_media_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reviewed and (tg_op = 'INSERT' or not old.reviewed) then
    if not (public.launch_is_reviewer() or public.launch_is_service()) then
      raise exception 'Only an owner or a reviewer can mark an image reviewed.' using errcode = '42501';
    end if;
    new.reviewed_by := coalesce(nullif(public.launch_email(), ''), 'system'); new.reviewed_at := now();
  end if;
  if tg_op = 'UPDATE' and old.reviewed and (new.path is distinct from old.path or new.sha256 is distinct from old.sha256) then
    new.reviewed := false; new.reviewed_by := null; new.reviewed_at := null;
  end if;
  if tg_op = 'INSERT' then new.uploaded_by := coalesce(nullif(public.launch_email(), ''), new.uploaded_by); end if;
  return new;
end;
$$;
create trigger media_guard before insert or update on public.media
  for each row execute function public.launch_media_guard();

create table public.downloads (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  title text not null,
  kind text not null default 'pdf' check (kind in ('pdf', 'zip', 'other')),
  version text,
  date date,
  file text,
  release_url text,
  bytes bigint,
  sha256 text check (sha256 is null or sha256 ~ '^[a-f0-9]{64}$'),
  supersedes text,
  archived boolean not null default false,
  uploaded_by text,
  created_at timestamptz not null default now(),
  check (file is null or release_url is null),
  check (file is null or bytes is null or bytes <= 20971520)
);

-- ---------------------------------------------------------------- waitlist, events (written by functions only)

create table public.waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email extensions.citext not null unique,
  utm jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);

create table public.waitlist_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index waitlist_attempts_recent on public.waitlist_attempts (ip_hash, at desc);

create table public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  type text not null check (type in ('load', 'floor_or_nav', 'waitlist')),
  path text not null default '',
  utm jsonb not null default '{}'::jsonb,
  session_hash text
);
create index events_at on public.events (at desc);

-- ---------------------------------------------------------------- privileges and row-level security

alter table public.editors enable row level security;
alter table public.activity enable row level security;
alter table public.documents enable row level security;
alter table public.revisions enable row level security;
alter table public.publish_jobs enable row level security;
alter table public.figures enable row level security;
alter table public.figure_history enable row level security;
alter table public.media enable row level security;
alter table public.downloads enable row level security;
alter table public.waitlist_entries enable row level security;
alter table public.waitlist_attempts enable row level security;
alter table public.events enable row level security;

revoke all on public.editors, public.activity, public.documents, public.revisions, public.publish_jobs, public.figures,
  public.figure_history, public.media, public.downloads, public.waitlist_entries, public.waitlist_attempts, public.events
  from anon, authenticated, public;

grant select on public.editors, public.activity, public.revisions, public.publish_jobs, public.figure_history,
  public.waitlist_entries, public.events to authenticated;
grant select, insert, update on public.documents, public.figures, public.media, public.downloads to authenticated;
grant all on public.editors, public.activity, public.documents, public.revisions, public.publish_jobs, public.figures,
  public.figure_history, public.media, public.downloads, public.waitlist_entries, public.waitlist_attempts, public.events
  to service_role;

create policy editors_read on public.editors for select to authenticated using (public.launch_is_editor() or email = public.launch_email());
create policy activity_read on public.activity for select to authenticated using (public.launch_is_editor());
create policy revisions_read on public.revisions for select to authenticated using (public.launch_is_editor());
create policy publish_jobs_read on public.publish_jobs for select to authenticated using (public.launch_is_editor());
create policy figure_history_read on public.figure_history for select to authenticated using (public.launch_is_editor());
create policy waitlist_read on public.waitlist_entries for select to authenticated using (public.launch_is_editor());
create policy events_read on public.events for select to authenticated using (public.launch_is_editor());

create policy documents_read on public.documents for select to authenticated using (public.launch_is_editor());
create policy documents_add on public.documents for insert to authenticated with check (public.launch_is_editor());
create policy documents_edit on public.documents for update to authenticated using (public.launch_is_editor()) with check (public.launch_is_editor());

create policy figures_read on public.figures for select to authenticated using (public.launch_is_editor());
create policy figures_add on public.figures for insert to authenticated with check (public.launch_is_editor());
create policy figures_edit on public.figures for update to authenticated using (public.launch_is_editor()) with check (public.launch_is_editor());

create policy media_read on public.media for select to authenticated using (public.launch_is_editor());
create policy media_add on public.media for insert to authenticated with check (public.launch_is_editor());
create policy media_edit on public.media for update to authenticated using (public.launch_is_editor()) with check (public.launch_is_editor());

create policy downloads_read on public.downloads for select to authenticated using (public.launch_is_editor());
create policy downloads_add on public.downloads for insert to authenticated with check (public.launch_is_editor());
create policy downloads_edit on public.downloads for update to authenticated using (public.launch_is_editor()) with check (public.launch_is_editor());

-- No delete policy anywhere: archive instead. Team changes go through the team-admin function.

revoke execute on function public.launch_is_editor(), public.launch_is_owner(), public.launch_is_reviewer(), public.launch_touch(),
  public.launch_log(text, text, jsonb) from public, anon;
grant execute on function public.launch_is_editor(), public.launch_is_owner(), public.launch_is_reviewer(), public.launch_touch(),
  public.launch_log(text, text, jsonb), public.launch_email(), public.launch_is_service() to authenticated, service_role;

-- ---------------------------------------------------------------- storage: drafts only; published files live in the repo

insert into storage.buckets (id, name, public, file_size_limit)
values ('media-drafts', 'media-drafts', false, 20971520), ('downloads', 'downloads', false, 20971520)
on conflict (id) do nothing;

create policy launch_storage_read on storage.objects for select to authenticated
  using (bucket_id in ('media-drafts', 'downloads') and public.launch_is_editor());
create policy launch_storage_add on storage.objects for insert to authenticated
  with check (bucket_id in ('media-drafts', 'downloads') and public.launch_is_editor());
create policy launch_storage_edit on storage.objects for update to authenticated
  using (bucket_id in ('media-drafts', 'downloads') and public.launch_is_editor())
  with check (bucket_id in ('media-drafts', 'downloads') and public.launch_is_editor());

-- ---------------------------------------------------------------- owner export

create or replace function public.launch_export() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.launch_is_owner() then raise exception 'Only an owner can export.' using errcode = '42501'; end if;
  perform public.launch_log('export', null, '{}'::jsonb);
  return jsonb_build_object(
    'exported_at', now(),
    'waitlist_entries', coalesce((select jsonb_agg(to_jsonb(w) order by w.created_at) from public.waitlist_entries w), '[]'::jsonb),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'type', d.type, 'title', d.title, 'status', d.status, 'draft_version', d.draft_version, 'draft', d.draft) order by d.id) from public.documents d), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.launch_export() from public, anon;
grant execute on function public.launch_export() to authenticated;
