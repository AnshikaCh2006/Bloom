-- =============================================================================
-- Bloom — Migration 0011: Bloom AI Agent Action History & Approvals
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing tables, data, and RLS policies.
-- =============================================================================

create table if not exists public.ai_agent_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid,
  client_id uuid,
  idempotency_key text not null check (length(trim(idempotency_key)) > 0),
  tool_name text not null check (
    tool_name in (
      'create_calendar_entry',
      'update_calendar_entry',
      'create_task',
      'complete_task',
      'create_notebook',
      'append_note_to_notebook',
      'create_folder',
      'update_brand_kit'
    )
  ),
  target_workspace text not null default 'Personal',
  status text not null default 'pending' check (
    status in ('pending', 'approved', 'rejected', 'executed', 'failed', 'undone')
  ),
  is_destructive boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  previous_snapshot jsonb,
  created_record_id uuid,
  result_summary text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  executed_at timestamptz,
  constraint ai_agent_actions_user_idempotency_unique unique (user_id, idempotency_key),
  constraint ai_agent_actions_client_owner_fkey
    foreign key (client_id, user_id)
    references public.clients (id, user_id)
    on delete cascade
);

create index if not exists idx_ai_agent_actions_user_created
  on public.ai_agent_actions (user_id, created_at desc);

create index if not exists idx_ai_agent_actions_user_status
  on public.ai_agent_actions (user_id, status, created_at desc);

drop trigger if exists trg_ai_agent_actions_updated_at on public.ai_agent_actions;
create trigger trg_ai_agent_actions_updated_at
  before update on public.ai_agent_actions
  for each row execute function public.set_updated_at();

alter table public.ai_agent_actions enable row level security;

drop policy if exists "ai_agent_actions_select_own" on public.ai_agent_actions;
drop policy if exists "ai_agent_actions_insert_own" on public.ai_agent_actions;
drop policy if exists "ai_agent_actions_update_own" on public.ai_agent_actions;
drop policy if exists "ai_agent_actions_delete_own" on public.ai_agent_actions;

create policy "ai_agent_actions_select_own"
  on public.ai_agent_actions for select
  to authenticated
  using (user_id = auth.uid());

create policy "ai_agent_actions_insert_own"
  on public.ai_agent_actions for insert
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

create policy "ai_agent_actions_update_own"
  on public.ai_agent_actions for update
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

create policy "ai_agent_actions_delete_own"
  on public.ai_agent_actions for delete
  to authenticated
  using (user_id = auth.uid());
