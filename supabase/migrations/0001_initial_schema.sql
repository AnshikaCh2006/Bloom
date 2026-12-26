-- =============================================================================
-- Bloom — Initial Database Schema, Row Level Security & Private Storage Setup
-- =============================================================================
-- Run this manually in the Supabase SQL Editor AFTER reviewing and replacing
-- 'YOUR_AUTHORIZED_GOOGLE_EMAIL@gmail.com' below with your real Google email.
--
-- Security design:
-- 1. Deny-by-default allowlist (`public.allowed_emails`) with RLS enabled and
--    NO public/client policies (editable only from Supabase Dashboard / SQL).
-- 2. Database trigger on `auth.users` blocks unauthorized signups at the DB
--    layer (pair this with disabling public signups / allowlisting in Auth).
-- 3. Every public table has Row Level Security enabled and requires BOTH:
--      - `user_id = auth.uid()` (owner isolation)
--      - `public.is_authorized_user()` (backend allowlist enforcement)
-- 4. Composite foreign keys `(client_id, user_id)` and `(folder_id, user_id)`
--    prevent linking records across different owners.
-- 5. Personal and client tasks/notes are strictly separated via CHECK rules.
-- 6. Storage buckets are private (`public = false`) and restricted to the
--    authenticated, authorized owner's `<user_id>/...` path prefix.
-- =============================================================================

-- Required for gen_random_uuid()
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Enums
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'content_type_enum') then
    create type public.content_type_enum as enum (
      'Single Post',
      'Carousel',
      'Reel'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'task_scope_enum') then
    create type public.task_scope_enum as enum (
      'personal',
      'client'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'folder_color_enum') then
    create type public.folder_color_enum as enum (
      'purple',
      'yellow',
      'orange',
      'green',
      'pink'
    );
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Utility: updated_at trigger function
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Private Allowlist Table (Single authorized Google account initially)
-- -----------------------------------------------------------------------------
create table if not exists public.allowed_emails (
  email text primary key check (email = lower(email)),
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.allowed_emails enable row level security;
-- Intentionally NO select/insert/update/delete policies for anon or authenticated.
-- Manage this table exclusively in Supabase SQL Editor or Dashboard.

-- Authorized Google account (lowercase enforced by CHECK constraint):
insert into public.allowed_emails (email, notes)
values ('ch.24anshika@gmail.com', 'Primary Bloom owner')
on conflict (email) do update set is_active = true;

-- Helper function used across RLS policies and OAuth callback verification
create or replace function public.is_authorized_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.allowed_emails ae
    where ae.email = lower(coalesce(auth.jwt() ->> 'email', ''))
      and ae.is_active = true
  );
$$;

revoke all on function public.is_authorized_user() from public;
grant execute on function public.is_authorized_user() to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Tables
-- -----------------------------------------------------------------------------

-- 4.1 User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 4.2 Clients (with optional logo path in private `client-logos` bucket)
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  logo_path text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint clients_id_user_id_unique unique (id, user_id)
);

create index if not exists idx_clients_user_id on public.clients (user_id);

drop trigger if exists trg_clients_updated_at on public.clients;
create trigger trg_clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

-- 4.3 Content Calendar Entries
-- Contains strictly: client_id, scheduled_date, content_type, content_idea, content_description.
-- NO separate title field.
create table if not exists public.content_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null,
  scheduled_date date not null,
  content_type public.content_type_enum not null,
  content_idea text not null check (length(trim(content_idea)) > 0),
  content_description text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint content_entries_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create index if not exists idx_content_entries_user_client_date
  on public.content_entries (user_id, client_id, scheduled_date);

drop trigger if exists trg_content_entries_updated_at on public.content_entries;
create trigger trg_content_entries_updated_at
  before update on public.content_entries
  for each row execute function public.set_updated_at();

-- 4.4 Tasks (personal and client task lists strictly separated)
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scope public.task_scope_enum not null,
  client_id uuid,
  text text not null check (length(trim(text)) > 0),
  completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint tasks_scope_client_separation check (
    (scope = 'personal' and client_id is null)
    or (scope = 'client' and client_id is not null)
  ),
  constraint tasks_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create index if not exists idx_tasks_user_scope_client
  on public.tasks (user_id, scope, client_id);

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- 4.5 Quick Notes (separate note per personal list and per individual client list)
create table if not exists public.quick_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scope public.task_scope_enum not null,
  client_id uuid,
  content text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint quick_notes_scope_client_separation check (
    (scope = 'personal' and client_id is null)
    or (scope = 'client' and client_id is not null)
  ),
  constraint quick_notes_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create unique index if not exists idx_quick_notes_unique_personal
  on public.quick_notes (user_id)
  where scope = 'personal';

create unique index if not exists idx_quick_notes_unique_client
  on public.quick_notes (user_id, client_id)
  where scope = 'client';

drop trigger if exists trg_quick_notes_updated_at on public.quick_notes;
create trigger trg_quick_notes_updated_at
  before update on public.quick_notes
  for each row execute function public.set_updated_at();

-- 4.6 Folders & Subfolders
create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  client_id uuid,
  parent_id uuid,
  color public.folder_color_enum not null default 'purple',
  is_client_root boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint folders_id_user_id_unique unique (id, user_id),
  constraint folders_client_root_requires_client check (
    not is_client_root or (client_id is not null and parent_id is null)
  ),
  constraint folders_no_self_parent check (parent_id is null or parent_id <> id),
  constraint folders_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade,
  constraint folders_parent_owner_fkey
    foreign key (parent_id, user_id)
    references public.folders (id, user_id)
    on delete cascade
);

create unique index if not exists idx_folders_unique_client_root
  on public.folders (user_id, client_id)
  where is_client_root = true;

create index if not exists idx_folders_user_parent
  on public.folders (user_id, parent_id);

drop trigger if exists trg_folders_updated_at on public.folders;
create trigger trg_folders_updated_at
  before update on public.folders
  for each row execute function public.set_updated_at();

-- 4.7 Uploaded Files (metadata pointing to private `client-files` bucket)
create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  folder_id uuid not null,
  client_id uuid,
  name text not null check (length(trim(name)) > 0),
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint files_folder_owner_fkey
    foreign key (folder_id, user_id)
    references public.folders (id, user_id)
    on delete cascade,
  constraint files_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create index if not exists idx_files_user_folder on public.files (user_id, folder_id);

drop trigger if exists trg_files_updated_at on public.files;
create trigger trg_files_updated_at
  before update on public.files
  for each row execute function public.set_updated_at();

-- 4.8 Uploaded Calendar PDFs (metadata pointing to private `calendar-pdfs` bucket)
create table if not exists public.calendar_pdfs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null,
  file_name text not null check (length(trim(file_name)) > 0),
  storage_path text not null unique,
  size_bytes bigint not null check (size_bytes >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  constraint calendar_pdfs_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create index if not exists idx_calendar_pdfs_user_client
  on public.calendar_pdfs (user_id, client_id);

-- -----------------------------------------------------------------------------
-- 5. Backend-Enforced Auth Triggers (No Public Registration)
-- -----------------------------------------------------------------------------

-- Block unauthorized emails from creating an auth.users record
create or replace function public.enforce_allowed_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.allowed_emails ae
    where ae.email = lower(coalesce(new.email, ''))
      and ae.is_active = true
  ) then
    raise exception 'Unauthorized email: access to Bloom is restricted to approved accounts.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_allowed_signup on auth.users;
create trigger trg_enforce_allowed_signup
  before insert on auth.users
  for each row execute function public.enforce_allowed_signup();

-- Auto-create profile row for authorized users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
  set
    email = excluded.email,
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url);

  return new;
end;
$$;

drop trigger if exists trg_on_auth_user_created on auth.users;
create trigger trg_on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) on Every Table
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.content_entries enable row level security;
alter table public.tasks enable row level security;
alter table public.quick_notes enable row level security;
alter table public.folders enable row level security;
alter table public.files enable row level security;
alter table public.calendar_pdfs enable row level security;

-- profiles
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() and public.is_authorized_user());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() and public.is_authorized_user())
  with check (id = auth.uid() and public.is_authorized_user());

-- clients
create policy "clients_select_own"
  on public.clients for select
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

create policy "clients_insert_own"
  on public.clients for insert
  to authenticated
  with check (user_id = auth.uid() and public.is_authorized_user());

create policy "clients_update_own"
  on public.clients for update
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user())
  with check (user_id = auth.uid() and public.is_authorized_user());

create policy "clients_delete_own"
  on public.clients for delete
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

-- content_entries
create policy "content_entries_select_own"
  on public.content_entries for select
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

create policy "content_entries_insert_own"
  on public.content_entries for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.user_id = auth.uid()
    )
  );

create policy "content_entries_update_own"
  on public.content_entries for update
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user())
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.user_id = auth.uid()
    )
  );

create policy "content_entries_delete_own"
  on public.content_entries for delete
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

-- tasks
create policy "tasks_select_own"
  on public.tasks for select
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

create policy "tasks_insert_own"
  on public.tasks for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and (
      (scope = 'personal' and client_id is null)
      or (
        scope = 'client'
        and client_id is not null
        and exists (
          select 1 from public.clients c
          where c.id = client_id and c.user_id = auth.uid()
        )
      )
    )
  );

create policy "tasks_update_own"
  on public.tasks for update
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user())
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and (
      (scope = 'personal' and client_id is null)
      or (
        scope = 'client'
        and client_id is not null
        and exists (
          select 1 from public.clients c
          where c.id = client_id and c.user_id = auth.uid()
        )
      )
    )
  );

create policy "tasks_delete_own"
  on public.tasks for delete
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

-- quick_notes
create policy "quick_notes_select_own"
  on public.quick_notes for select
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

create policy "quick_notes_insert_own"
  on public.quick_notes for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and (
      (scope = 'personal' and client_id is null)
      or (
        scope = 'client'
        and client_id is not null
        and exists (
          select 1 from public.clients c
          where c.id = client_id and c.user_id = auth.uid()
        )
      )
    )
  );

create policy "quick_notes_update_own"
  on public.quick_notes for update
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user())
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and (
      (scope = 'personal' and client_id is null)
      or (
        scope = 'client'
        and client_id is not null
        and exists (
          select 1 from public.clients c
          where c.id = client_id and c.user_id = auth.uid()
        )
      )
    )
  );

create policy "quick_notes_delete_own"
  on public.quick_notes for delete
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

-- folders
create policy "folders_select_own"
  on public.folders for select
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

create policy "folders_insert_own"
  on public.folders for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and (
      client_id is null
      or exists (
        select 1 from public.clients c
        where c.id = client_id and c.user_id = auth.uid()
      )
    )
    and (
      parent_id is null
      or exists (
        select 1 from public.folders p
        where p.id = parent_id and p.user_id = auth.uid()
      )
    )
  );

create policy "folders_update_own"
  on public.folders for update
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user())
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and (
      client_id is null
      or exists (
        select 1 from public.clients c
        where c.id = client_id and c.user_id = auth.uid()
      )
    )
    and (
      parent_id is null
      or exists (
        select 1 from public.folders p
        where p.id = parent_id and p.user_id = auth.uid()
      )
    )
  );

create policy "folders_delete_own"
  on public.folders for delete
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

-- files
create policy "files_select_own"
  on public.files for select
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

create policy "files_insert_own"
  on public.files for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and exists (
      select 1 from public.folders f
      where f.id = folder_id and f.user_id = auth.uid()
    )
    and (
      client_id is null
      or exists (
        select 1 from public.clients c
        where c.id = client_id and c.user_id = auth.uid()
      )
    )
  );

create policy "files_update_own"
  on public.files for update
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user())
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and exists (
      select 1 from public.folders f
      where f.id = folder_id and f.user_id = auth.uid()
    )
  );

create policy "files_delete_own"
  on public.files for delete
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

-- calendar_pdfs
create policy "calendar_pdfs_select_own"
  on public.calendar_pdfs for select
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

create policy "calendar_pdfs_insert_own"
  on public.calendar_pdfs for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.is_authorized_user()
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.user_id = auth.uid()
    )
  );

create policy "calendar_pdfs_delete_own"
  on public.calendar_pdfs for delete
  to authenticated
  using (user_id = auth.uid() and public.is_authorized_user());

-- -----------------------------------------------------------------------------
-- 7. Private Storage Buckets & Secure Storage Policies
-- -----------------------------------------------------------------------------
-- All buckets are private (`public = false`).
-- Path convention for every uploaded object:
--   `<auth.uid()>/<optional-client-id-or-folder-id>/<filename>`

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'client-logos',
    'client-logos',
    false,
    5242880, -- 5 MB
    array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
  ),
  (
    'calendar-pdfs',
    'calendar-pdfs',
    false,
    26214400, -- 25 MB
    array['application/pdf']
  ),
  (
    'client-files',
    'client-files',
    false,
    52428800, -- 50 MB
    null
  )
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS policies (restricted to authorized authenticated owner's folder)
create policy "bloom_storage_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id in ('client-logos', 'calendar-pdfs', 'client-files')
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_authorized_user()
  );

create policy "bloom_storage_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('client-logos', 'calendar-pdfs', 'client-files')
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_authorized_user()
  );

create policy "bloom_storage_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id in ('client-logos', 'calendar-pdfs', 'client-files')
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_authorized_user()
  )
  with check (
    bucket_id in ('client-logos', 'calendar-pdfs', 'client-files')
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_authorized_user()
  );

create policy "bloom_storage_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('client-logos', 'calendar-pdfs', 'client-files')
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_authorized_user()
  );
