-- =============================================================================
-- Bloom — Migration 0010: Citation Metadata for Bloom AI Search & Research
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing tables, messages, and RLS policies.
-- =============================================================================

alter table public.ai_messages
  add column if not exists citations jsonb not null default '[]'::jsonb;
