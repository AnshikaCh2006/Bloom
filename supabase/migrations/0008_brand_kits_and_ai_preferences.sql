-- =============================================================================
-- Bloom — Migration 0008: Client Brand Kits & Personal AI Preferences
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing tables, storage policies, and user data.
-- =============================================================================

-- 1. Client Brand Kits (strictly 1-to-1 per client, owner-isolated)
create table if not exists public.client_brand_kits (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  business_description text not null default '',
  industry text not null default '',
  products_services text not null default '',
  target_audience text not null default '',
  brand_personality text not null default '',
  tone_of_voice text not null default '',
  brand_colors jsonb not null default '[]'::jsonb,
  brand_typography text not null default '',
  preferred_content_styles text not null default '',
  social_handles text not null default '',
  website text not null default '',
  competitors text not null default '',
  words_to_avoid text not null default '',
  custom_ai_instructions text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint client_brand_kits_client_unique unique (client_id),
  constraint client_brand_kits_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create index if not exists idx_client_brand_kits_user_client
  on public.client_brand_kits (user_id, client_id);

drop trigger if exists trg_client_brand_kits_updated_at on public.client_brand_kits;
create trigger trg_client_brand_kits_updated_at
  before update on public.client_brand_kits
  for each row execute function public.set_updated_at();

alter table public.client_brand_kits enable row level security;

drop policy if exists "client_brand_kits_select_own" on public.client_brand_kits;
drop policy if exists "client_brand_kits_insert_own" on public.client_brand_kits;
drop policy if exists "client_brand_kits_update_own" on public.client_brand_kits;
drop policy if exists "client_brand_kits_delete_own" on public.client_brand_kits;

create policy "client_brand_kits_select_own"
  on public.client_brand_kits for select
  to authenticated
  using (user_id = auth.uid());

create policy "client_brand_kits_insert_own"
  on public.client_brand_kits for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.user_id = auth.uid()
    )
  );

create policy "client_brand_kits_update_own"
  on public.client_brand_kits for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.user_id = auth.uid()
    )
  );

create policy "client_brand_kits_delete_own"
  on public.client_brand_kits for delete
  to authenticated
  using (user_id = auth.uid());

-- 2. Personal AI Preferences (1-to-1 per user)
create table if not exists public.user_ai_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  about_me text not null default '',
  preferred_language text not null default '',
  preferred_response_style text not null default '',
  custom_instructions text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_user_ai_preferences_updated_at on public.user_ai_preferences;
create trigger trg_user_ai_preferences_updated_at
  before update on public.user_ai_preferences
  for each row execute function public.set_updated_at();

alter table public.user_ai_preferences enable row level security;

drop policy if exists "user_ai_preferences_select_own" on public.user_ai_preferences;
drop policy if exists "user_ai_preferences_insert_own" on public.user_ai_preferences;
drop policy if exists "user_ai_preferences_update_own" on public.user_ai_preferences;
drop policy if exists "user_ai_preferences_delete_own" on public.user_ai_preferences;

create policy "user_ai_preferences_select_own"
  on public.user_ai_preferences for select
  to authenticated
  using (user_id = auth.uid());

create policy "user_ai_preferences_insert_own"
  on public.user_ai_preferences for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "user_ai_preferences_update_own"
  on public.user_ai_preferences for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "user_ai_preferences_delete_own"
  on public.user_ai_preferences for delete
  to authenticated
  using (user_id = auth.uid());
