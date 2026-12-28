-- =============================================================================
-- Bloom — Migration 0013: Content Calendar Posting Status
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing content entries, scheduled dates, and RLS policies.
-- =============================================================================

alter table public.content_entries
  add column if not exists is_posted boolean not null default false,
  add column if not exists posted_at timestamptz;

create index if not exists idx_content_entries_user_client_posted
  on public.content_entries (user_id, client_id, is_posted, scheduled_date);
