-- =============================================================================
-- Bloom — Migration 0003: Multi-User Registration & Fix "Database error saving new user"
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Does NOT delete any existing data or disable Row Level Security.
--
-- What this migration fixes:
-- 1. Removes the `trg_enforce_allowed_signup` BEFORE INSERT trigger on
--    `auth.users` that blocked new registrations and caused Supabase Auth to
--    return "Database error saving new user."
-- 2. Keeps `public.allowed_emails` table untouched (no data deleted) but no
--    longer blocks newly registered users from signing in or using their own
--    isolated workspace.
-- 3. Hardens `public.handle_new_user()` with explicit `search_path`,
--    `supabase_auth_admin` permissions, Google OAuth `picture` / `email`
--    fallbacks, and duplicate-email conflict protection.
-- 4. Updates RLS policies on every table and private storage bucket so EVERY
--    authenticated user has strictly isolated access to ONLY their own data
--    (`user_id = auth.uid()` / `(storage.foldername(name))[1] = auth.uid()::text`).
-- =============================================================================

-- 1. Remove the blocking single-email signup trigger from auth.users
drop trigger if exists trg_enforce_allowed_signup on auth.users;

-- Keep allowed_emails table intact (no data deleted)
-- Update helper function so legacy calls allow any authenticated user
create or replace function public.is_authorized_user()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select auth.uid() is not null;
$$;

revoke all on function public.is_authorized_user() from public;
grant execute on function public.is_authorized_user() to authenticated;

-- 2. Ensure supabase_auth_admin permissions for automatic profile creation
grant usage on schema public to supabase_auth_admin;
grant select, insert, update on table public.profiles to supabase_auth_admin;

-- 3. Harden handle_new_user() AFTER INSERT trigger on auth.users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text;
  v_full_name text;
  v_avatar_url text;
begin
  v_email := lower(
    trim(
      coalesce(
        nullif(new.email, ''),
        new.raw_user_meta_data ->> 'email',
        ''
      )
    )
  );

  -- Never crash auth.users insert if metadata is transiently sparse
  if v_email = '' then
    v_email := new.id::text || '@unknown.local';
  end if;

  v_full_name := nullif(
    trim(
      coalesce(
        new.raw_user_meta_data ->> 'full_name',
        new.raw_user_meta_data ->> 'name',
        ''
      )
    ),
    ''
  );

  v_avatar_url := nullif(
    trim(
      coalesce(
        new.raw_user_meta_data ->> 'avatar_url',
        new.raw_user_meta_data ->> 'picture',
        ''
      )
    ),
    ''
  );

  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, v_email, v_full_name, v_avatar_url)
  on conflict (id) do update
  set
    email = excluded.email,
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
    updated_at = timezone('utc', now());

  return new;
exception
  when unique_violation then
    update public.profiles
    set
      full_name = coalesce(v_full_name, full_name),
      avatar_url = coalesce(v_avatar_url, avatar_url),
      updated_at = timezone('utc', now())
    where lower(trim(email)) = v_email;
    return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to supabase_auth_admin;

drop trigger if exists trg_on_auth_user_created on auth.users;
create trigger trg_on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Keep strict RLS enabled on every table (owner-isolated per auth.uid())
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.content_entries enable row level security;
alter table public.tasks enable row level security;
alter table public.quick_notes enable row level security;
alter table public.folders enable row level security;
alter table public.files enable row level security;
alter table public.calendar_pdfs enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- clients
drop policy if exists "clients_select_own" on public.clients;
drop policy if exists "clients_insert_own" on public.clients;
drop policy if exists "clients_update_own" on public.clients;
drop policy if exists "clients_delete_own" on public.clients;

create policy "clients_select_own"
  on public.clients for select
  to authenticated
  using (user_id = auth.uid());

create policy "clients_insert_own"
  on public.clients for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "clients_update_own"
  on public.clients for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "clients_delete_own"
  on public.clients for delete
  to authenticated
  using (user_id = auth.uid());

-- content_entries
drop policy if exists "content_entries_select_own" on public.content_entries;
drop policy if exists "content_entries_insert_own" on public.content_entries;
drop policy if exists "content_entries_update_own" on public.content_entries;
drop policy if exists "content_entries_delete_own" on public.content_entries;

create policy "content_entries_select_own"
  on public.content_entries for select
  to authenticated
  using (user_id = auth.uid());

create policy "content_entries_insert_own"
  on public.content_entries for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.user_id = auth.uid()
    )
  );

create policy "content_entries_update_own"
  on public.content_entries for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.user_id = auth.uid()
    )
  );

create policy "content_entries_delete_own"
  on public.content_entries for delete
  to authenticated
  using (user_id = auth.uid());

-- tasks (personal and client task lists strictly separated)
drop policy if exists "tasks_select_own" on public.tasks;
drop policy if exists "tasks_insert_own" on public.tasks;
drop policy if exists "tasks_update_own" on public.tasks;
drop policy if exists "tasks_delete_own" on public.tasks;

create policy "tasks_select_own"
  on public.tasks for select
  to authenticated
  using (user_id = auth.uid());

create policy "tasks_insert_own"
  on public.tasks for insert
  to authenticated
  with check (
    user_id = auth.uid()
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
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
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
  using (user_id = auth.uid());

-- quick_notes
drop policy if exists "quick_notes_select_own" on public.quick_notes;
drop policy if exists "quick_notes_insert_own" on public.quick_notes;
drop policy if exists "quick_notes_update_own" on public.quick_notes;
drop policy if exists "quick_notes_delete_own" on public.quick_notes;

create policy "quick_notes_select_own"
  on public.quick_notes for select
  to authenticated
  using (user_id = auth.uid());

create policy "quick_notes_insert_own"
  on public.quick_notes for insert
  to authenticated
  with check (
    user_id = auth.uid()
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
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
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
  using (user_id = auth.uid());

-- folders
drop policy if exists "folders_select_own" on public.folders;
drop policy if exists "folders_insert_own" on public.folders;
drop policy if exists "folders_update_own" on public.folders;
drop policy if exists "folders_delete_own" on public.folders;

create policy "folders_select_own"
  on public.folders for select
  to authenticated
  using (user_id = auth.uid());

create policy "folders_insert_own"
  on public.folders for insert
  to authenticated
  with check (
    user_id = auth.uid()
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
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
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
  using (user_id = auth.uid());

-- files
drop policy if exists "files_select_own" on public.files;
drop policy if exists "files_insert_own" on public.files;
drop policy if exists "files_update_own" on public.files;
drop policy if exists "files_delete_own" on public.files;

create policy "files_select_own"
  on public.files for select
  to authenticated
  using (user_id = auth.uid());

create policy "files_insert_own"
  on public.files for insert
  to authenticated
  with check (
    user_id = auth.uid()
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
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.folders f
      where f.id = folder_id and f.user_id = auth.uid()
    )
  );

create policy "files_delete_own"
  on public.files for delete
  to authenticated
  using (user_id = auth.uid());

-- calendar_pdfs
drop policy if exists "calendar_pdfs_select_own" on public.calendar_pdfs;
drop policy if exists "calendar_pdfs_insert_own" on public.calendar_pdfs;
drop policy if exists "calendar_pdfs_delete_own" on public.calendar_pdfs;

create policy "calendar_pdfs_select_own"
  on public.calendar_pdfs for select
  to authenticated
  using (user_id = auth.uid());

create policy "calendar_pdfs_insert_own"
  on public.calendar_pdfs for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.user_id = auth.uid()
    )
  );

create policy "calendar_pdfs_delete_own"
  on public.calendar_pdfs for delete
  to authenticated
  using (user_id = auth.uid());

-- 5. Storage Policies (strictly owner-isolated per auth.uid() folder prefix)
drop policy if exists "bloom_storage_select_own" on storage.objects;
drop policy if exists "bloom_storage_insert_own" on storage.objects;
drop policy if exists "bloom_storage_update_own" on storage.objects;
drop policy if exists "bloom_storage_delete_own" on storage.objects;

create policy "bloom_storage_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id in ('client-logos', 'calendar-pdfs', 'client-files')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "bloom_storage_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('client-logos', 'calendar-pdfs', 'client-files')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "bloom_storage_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id in ('client-logos', 'calendar-pdfs', 'client-files')
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id in ('client-logos', 'calendar-pdfs', 'client-files')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "bloom_storage_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('client-logos', 'calendar-pdfs', 'client-files')
    and (storage.foldername(name))[1] = auth.uid()::text
  );
