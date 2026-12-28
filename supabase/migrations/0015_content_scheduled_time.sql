-- =============================================================================
-- Bloom — Migration 0015: Optional Scheduled Time for Content Calendar
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing content entries, scheduled dates, and RLS policies.
-- =============================================================================

alter table public.content_entries
  add column if not exists scheduled_time text;
