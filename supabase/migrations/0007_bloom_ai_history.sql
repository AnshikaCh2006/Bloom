-- =============================================================================
-- Bloom — Migration 0007: Bloom AI Conversations & Messages History
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing tables, storage policies, and user data.
-- =============================================================================

-- 1. AI Conversations table (General AI or strictly client-scoped)
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid,
  title text not null check (length(trim(title)) > 0),
  is_pinned boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint ai_conversations_id_user_id_unique unique (id, user_id),
  constraint ai_conversations_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create index if not exists idx_ai_conversations_user_list
  on public.ai_conversations (user_id, is_archived, is_pinned desc, updated_at desc);

create index if not exists idx_ai_conversations_user_client
  on public.ai_conversations (user_id, client_id, is_archived, is_pinned desc, updated_at desc);

drop trigger if exists trg_ai_conversations_updated_at on public.ai_conversations;
create trigger trg_ai_conversations_updated_at
  before update on public.ai_conversations
  for each row execute function public.set_updated_at();

-- 2. AI Messages table (strictly owned via conversation_id + user_id)
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '',
  model text,
  response_status text not null default 'completed' check (
    response_status in ('completed', 'stopped', 'error')
  ),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint ai_messages_conversation_owner_fkey
    foreign key (conversation_id, user_id)
    references public.ai_conversations (id, user_id)
    on delete cascade
);

create index if not exists idx_ai_messages_conv_created
  on public.ai_messages (conversation_id, created_at asc);

create index if not exists idx_ai_messages_user_created
  on public.ai_messages (user_id, created_at desc);

drop trigger if exists trg_ai_messages_updated_at on public.ai_messages;
create trigger trg_ai_messages_updated_at
  before update on public.ai_messages
  for each row execute function public.set_updated_at();

-- 3. Strict Row Level Security on ai_conversations & ai_messages
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;

drop policy if exists "ai_conversations_select_own" on public.ai_conversations;
drop policy if exists "ai_conversations_insert_own" on public.ai_conversations;
drop policy if exists "ai_conversations_update_own" on public.ai_conversations;
drop policy if exists "ai_conversations_delete_own" on public.ai_conversations;

create policy "ai_conversations_select_own"
  on public.ai_conversations for select
  to authenticated
  using (user_id = auth.uid());

create policy "ai_conversations_insert_own"
  on public.ai_conversations for insert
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

create policy "ai_conversations_update_own"
  on public.ai_conversations for update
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

create policy "ai_conversations_delete_own"
  on public.ai_conversations for delete
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "ai_messages_select_own" on public.ai_messages;
drop policy if exists "ai_messages_insert_own" on public.ai_messages;
drop policy if exists "ai_messages_update_own" on public.ai_messages;
drop policy if exists "ai_messages_delete_own" on public.ai_messages;

create policy "ai_messages_select_own"
  on public.ai_messages for select
  to authenticated
  using (user_id = auth.uid());

create policy "ai_messages_insert_own"
  on public.ai_messages for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.ai_conversations ac
      where ac.id = conversation_id and ac.user_id = auth.uid()
    )
  );

create policy "ai_messages_update_own"
  on public.ai_messages for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.ai_conversations ac
      where ac.id = conversation_id and ac.user_id = auth.uid()
    )
  );

create policy "ai_messages_delete_own"
  on public.ai_messages for delete
  to authenticated
  using (user_id = auth.uid());
