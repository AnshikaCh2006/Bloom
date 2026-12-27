-- =============================================================================
-- Bloom — Migration 0006: Digital Notebooks (Notes), Pages & Private Images
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing tables, storage policies, and user data.
-- =============================================================================

-- 1. Notebooks table (personal Main Notes or client-scoped notebooks)
create table if not exists public.notebooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scope public.task_scope_enum not null default 'personal',
  client_id uuid,
  title text not null check (length(trim(title)) > 0),
  cover_color public.folder_color_enum not null default 'purple',
  is_pinned boolean not null default false,
  page_count integer not null default 1 check (page_count >= 0),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint notebooks_id_user_id_unique unique (id, user_id),
  constraint notebooks_scope_client_separation check (
    (scope = 'personal' and client_id is null)
    or (scope = 'client' and client_id is not null)
  ),
  constraint notebooks_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create index if not exists idx_notebooks_user_scope_client
  on public.notebooks (user_id, scope, client_id, is_pinned desc, updated_at desc);

drop trigger if exists trg_notebooks_updated_at on public.notebooks;
create trigger trg_notebooks_updated_at
  before update on public.notebooks
  for each row execute function public.set_updated_at();

-- 2. Notebook pages table (separate A4 pages with rich text + vector drawings)
create table if not exists public.notebook_pages (
  id uuid primary key default gen_random_uuid(),
  notebook_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  page_order integer not null check (page_order >= 0),
  paper_style text not null default 'plain' check (
    paper_style in ('plain', 'ruled', 'grid', 'dotted')
  ),
  rich_content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  drawings jsonb not null default '[]'::jsonb,
  drawing_blocks jsonb not null default '[]'::jsonb,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint notebook_pages_notebook_owner_fkey
    foreign key (notebook_id, user_id)
    references public.notebooks (id, user_id)
    on delete cascade
);

create index if not exists idx_notebook_pages_notebook_order
  on public.notebook_pages (notebook_id, page_order asc);

drop trigger if exists trg_notebook_pages_updated_at on public.notebook_pages;
create trigger trg_notebook_pages_updated_at
  before update on public.notebook_pages
  for each row execute function public.set_updated_at();

-- 3. Strict Row Level Security on notebooks & notebook_pages
alter table public.notebooks enable row level security;
alter table public.notebook_pages enable row level security;

drop policy if exists "notebooks_select_own" on public.notebooks;
drop policy if exists "notebooks_insert_own" on public.notebooks;
drop policy if exists "notebooks_update_own" on public.notebooks;
drop policy if exists "notebooks_delete_own" on public.notebooks;

create policy "notebooks_select_own"
  on public.notebooks for select
  to authenticated
  using (user_id = auth.uid());

create policy "notebooks_insert_own"
  on public.notebooks for insert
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

create policy "notebooks_update_own"
  on public.notebooks for update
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

create policy "notebooks_delete_own"
  on public.notebooks for delete
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "notebook_pages_select_own" on public.notebook_pages;
drop policy if exists "notebook_pages_insert_own" on public.notebook_pages;
drop policy if exists "notebook_pages_update_own" on public.notebook_pages;
drop policy if exists "notebook_pages_delete_own" on public.notebook_pages;

create policy "notebook_pages_select_own"
  on public.notebook_pages for select
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1 from public.notebooks n
      where n.id = notebook_id and n.user_id = auth.uid()
    )
  );

create policy "notebook_pages_insert_own"
  on public.notebook_pages for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.notebooks n
      where n.id = notebook_id and n.user_id = auth.uid()
    )
  );

create policy "notebook_pages_update_own"
  on public.notebook_pages for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.notebooks n
      where n.id = notebook_id and n.user_id = auth.uid()
    )
  );

create policy "notebook_pages_delete_own"
  on public.notebook_pages for delete
  to authenticated
  using (user_id = auth.uid());

-- 4. Private Storage Bucket for inserted notebook images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'note-images',
  'note-images',
  false,
  10485760, -- 10 MB
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "bloom_note_images_select_own" on storage.objects;
drop policy if exists "bloom_note_images_insert_own" on storage.objects;
drop policy if exists "bloom_note_images_update_own" on storage.objects;
drop policy if exists "bloom_note_images_delete_own" on storage.objects;

create policy "bloom_note_images_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'note-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "bloom_note_images_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'note-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "bloom_note_images_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'note-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'note-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "bloom_note_images_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'note-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
