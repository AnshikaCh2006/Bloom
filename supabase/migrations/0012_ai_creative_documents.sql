-- =============================================================================
-- Bloom — Migration 0012: Bloom AI Creative Documents & Version History
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing tables, data, and RLS policies.
-- =============================================================================

-- 1. Creative Documents table
create table if not exists public.ai_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid,
  client_id uuid,
  title text not null check (length(trim(title)) > 0),
  doc_type text not null default 'general',
  content_markdown text not null default '',
  rich_content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint ai_documents_id_user_id_unique unique (id, user_id),
  constraint ai_documents_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create index if not exists idx_ai_documents_user_updated
  on public.ai_documents (user_id, updated_at desc);

create index if not exists idx_ai_documents_user_client
  on public.ai_documents (user_id, client_id, updated_at desc);

drop trigger if exists trg_ai_documents_updated_at on public.ai_documents;
create trigger trg_ai_documents_updated_at
  before update on public.ai_documents
  for each row execute function public.set_updated_at();

alter table public.ai_documents enable row level security;

drop policy if exists "ai_documents_select_own" on public.ai_documents;
drop policy if exists "ai_documents_insert_own" on public.ai_documents;
drop policy if exists "ai_documents_update_own" on public.ai_documents;
drop policy if exists "ai_documents_delete_own" on public.ai_documents;

create policy "ai_documents_select_own"
  on public.ai_documents for select
  to authenticated
  using (user_id = auth.uid());

create policy "ai_documents_insert_own"
  on public.ai_documents for insert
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
  );

create policy "ai_documents_update_own"
  on public.ai_documents for update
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
  );

create policy "ai_documents_delete_own"
  on public.ai_documents for delete
  to authenticated
  using (user_id = auth.uid());

-- 2. Creative Document Version History
create table if not exists public.ai_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  version integer not null check (version >= 1),
  title text not null,
  content_markdown text not null default '',
  rich_content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  constraint ai_document_versions_doc_owner_fkey
    foreign key (document_id, user_id)
    references public.ai_documents (id, user_id)
    on delete cascade
);

create index if not exists idx_ai_document_versions_doc
  on public.ai_document_versions (document_id, version desc);

alter table public.ai_document_versions enable row level security;

drop policy if exists "ai_document_versions_select_own" on public.ai_document_versions;
drop policy if exists "ai_document_versions_insert_own" on public.ai_document_versions;
drop policy if exists "ai_document_versions_delete_own" on public.ai_document_versions;

create policy "ai_document_versions_select_own"
  on public.ai_document_versions for select
  to authenticated
  using (user_id = auth.uid());

create policy "ai_document_versions_insert_own"
  on public.ai_document_versions for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.ai_documents d
      where d.id = document_id and d.user_id = auth.uid()
    )
  );

create policy "ai_document_versions_delete_own"
  on public.ai_document_versions for delete
  to authenticated
  using (user_id = auth.uid());
