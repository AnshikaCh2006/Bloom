-- =============================================================================
-- Bloom — Corrective Migration 0002: Fix "Database error saving new user"
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Does NOT delete existing data, disable RLS, or weaken private access rules.
-- =============================================================================

-- 1. Ensure allowlist table exists, stays locked down, and contains owner email
create table if not exists public.allowed_emails (
  email text primary key check (email = lower(trim(email))),
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.allowed_emails enable row level security;

insert into public.allowed_emails (email, is_active, notes)
values ('ch.24anshika@gmail.com', true, 'Primary Bloom owner')
on conflict (email) do update
set is_active = true;

-- 2. Ensure public.profiles exists with safe defaults
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.profiles enable row level security;

-- 3. Ensure supabase_auth_admin can run auth.users trigger functions cleanly
--    (Does NOT grant anon or authenticated access to allowed_emails.)
grant usage on schema public to supabase_auth_admin;
grant select on table public.allowed_emails to supabase_auth_admin;
grant select, insert, update on table public.profiles to supabase_auth_admin;

-- 4. Harden public.is_authorized_user() with explicit search_path & trim()
create or replace function public.is_authorized_user()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (
    select 1
    from public.allowed_emails ae
    where lower(trim(ae.email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
      and ae.is_active = true
  );
$$;

revoke all on function public.is_authorized_user() from public;
grant execute on function public.is_authorized_user() to authenticated;

-- 5. Fix enforce_allowed_signup() BEFORE INSERT trigger on auth.users
--    - Checks both new.email and raw_user_meta_data->>'email' (Google OAuth)
--    - Normalizes whitespace and case
--    - Uses explicit search_path = public, auth, pg_temp
--    - Still strictly rejects any non-allowlisted email
create or replace function public.enforce_allowed_signup()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text;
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

  if v_email = '' then
    raise exception 'Unauthorized signup: missing email address on new user.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.allowed_emails ae
    where lower(trim(ae.email)) = v_email
      and ae.is_active = true
  ) then
    raise exception 'Unauthorized email: access to Bloom is restricted to approved accounts.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_allowed_signup() from public, anon, authenticated;
grant execute on function public.enforce_allowed_signup() to supabase_auth_admin;

drop trigger if exists trg_enforce_allowed_signup on auth.users;
create trigger trg_enforce_allowed_signup
  before insert on auth.users
  for each row execute function public.enforce_allowed_signup();

-- 6. Fix handle_new_user() AFTER INSERT trigger on auth.users
--    - Safely resolves email from new.email or Google metadata
--    - Reads avatar from either avatar_url or Google's picture field
--    - Uses explicit search_path = public, auth, pg_temp
--    - Handles profile email conflicts without crashing first-time login
--    - Never deletes existing data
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

  if v_email = '' then
    raise exception 'Cannot create profile: missing email on auth.users row.'
      using errcode = '23502';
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
    -- Handle rare case where a profile row already exists for the same email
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

-- 7. Ensure existing profiles RLS policies remain intact (idempotent)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() and public.is_authorized_user());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() and public.is_authorized_user())
  with check (id = auth.uid() and public.is_authorized_user());

-- -----------------------------------------------------------------------------
-- Optional Verification Queries (run separately in SQL Editor to inspect)
-- -----------------------------------------------------------------------------
-- select * from public.allowed_emails;
--
-- select tgname, pg_get_triggerdef(oid)
-- from pg_trigger
-- where tgrelid = 'auth.users'::regclass and not tgisinternal;
--
-- select proname, prosecdef, proconfig
-- from pg_proc
-- where pronamespace = 'public'::regnamespace
--   and proname in ('is_authorized_user', 'enforce_allowed_signup', 'handle_new_user');
