-- =============================================================================
-- Bloom — Migration 0014: Content Calendar Published Post URL
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Preserves all existing content entries, scheduled dates, and RLS policies.
-- =============================================================================

alter table public.content_entries
  add column if not exists posted_url text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'content_entries_posted_url_http_check'
  ) then
    alter table public.content_entries
      add constraint content_entries_posted_url_http_check
      check (
        posted_url is null
        or length(trim(posted_url)) = 0
        or posted_url ~* '^https?://'
      );
  end if;
end $$;
