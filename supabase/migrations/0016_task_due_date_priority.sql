-- =============================================================================
-- Bloom — Migration 0016: Optional Due Dates & Priority Levels for Tasks
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing personal and client tasks and RLS policies.
-- =============================================================================

alter table public.tasks
  add column if not exists due_date date;

alter table public.tasks
  add column if not exists priority text not null default 'medium';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_priority_check'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_priority_check
      check (priority in ('high', 'medium', 'low'));
  end if;
end $$;

create index if not exists idx_tasks_due_date_priority
  on public.tasks (user_id, scope, client_id, completed, due_date, priority);
