-- =============================================================================
-- Bloom — Migration 0009: Bloom AI Private Attachments Storage & Metadata
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing tables, storage policies, and user data.
-- =============================================================================

-- 1. Create private storage bucket for Bloom AI attachments
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ai-attachments',
  'ai-attachments',
  false,
  15728640, -- 15 MB per file
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'text/plain'
  ]
)
on conflict (id) do nothing;

-- 2. Strict storage policies: users can ONLY access objects inside `<auth.uid()>/...`
drop policy if exists "ai_attachments_storage_select_own" on storage.objects;
drop policy if exists "ai_attachments_storage_insert_own" on storage.objects;
drop policy if exists "ai_attachments_storage_update_own" on storage.objects;
drop policy if exists "ai_attachments_storage_delete_own" on storage.objects;

create policy "ai_attachments_storage_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'ai-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "ai_attachments_storage_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'ai-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "ai_attachments_storage_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'ai-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "ai_attachments_storage_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'ai-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. Metadata table for persistent Bloom AI attachments
create table if not exists public.ai_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null,
  message_id uuid,
  client_id uuid,
  file_name text not null check (length(trim(file_name)) > 0),
  mime_type text not null,
  file_size bigint not null check (file_size >= 0 and file_size <= 15728640),
  storage_path text not null,
  source_type text not null default 'upload' check (source_type in ('upload', 'library')),
  extracted_summary text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  constraint ai_attachments_conv_owner_fkey
    foreign key (conversation_id, user_id)
    references public.ai_conversations (id, user_id)
    on delete cascade,
  constraint ai_attachments_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create index if not exists idx_ai_attachments_conv
  on public.ai_attachments (conversation_id, created_at asc);

create index if not exists idx_ai_attachments_user
  on public.ai_attachments (user_id, created_at desc);

alter table public.ai_attachments enable row level security;

drop policy if exists "ai_attachments_select_own" on public.ai_attachments;
drop policy if exists "ai_attachments_insert_own" on public.ai_attachments;
drop policy if exists "ai_attachments_delete_own" on public.ai_attachments;

create policy "ai_attachments_select_own"
  on public.ai_attachments for select
  to authenticated
  using (user_id = auth.uid());

create policy "ai_attachments_insert_own"
  on public.ai_attachments for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.ai_conversations ac
      where ac.id = conversation_id and ac.user_id = auth.uid()
    )
    and (
      client_id is null
      or exists (
        select 1 from public.clients c
        where c.id = client_id and c.user_id = auth.uid()
      )
    )
  );

create policy "ai_attachments_delete_own"
  on public.ai_attachments for delete
  to authenticated
  using (user_id = auth.uid());
