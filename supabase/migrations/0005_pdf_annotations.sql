-- =============================================================================
-- Bloom — Migration 0005: PDF Annotations Table & Strict RLS
-- =============================================================================
-- Safe, idempotent migration to run manually in Supabase SQL Editor.
-- Stores PDF annotations separately from the original uploaded PDF so original
-- documents are NEVER overwritten or modified.
-- =============================================================================

-- Ensure composite unique key exists on public.files for cross-record ownership FK
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'files_id_user_id_unique'
      and conrelid = 'public.files'::regclass
  ) then
    alter table public.files
      add constraint files_id_user_id_unique unique (id, user_id);
  end if;
end $$;

-- PDF annotations table (normalized 0..1 coordinates stored in `data` jsonb)
create table if not exists public.pdf_annotations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  file_id uuid not null,
  page_number integer not null check (page_number >= 1),
  annotation_type text not null check (
    annotation_type in (
      'highlight',
      'underline',
      'strikethrough',
      'area_highlight',
      'freehand',
      'note'
    )
  ),
  color text not null check (
    color in ('yellow', 'pink', 'purple', 'green', 'orange')
  ),
  data jsonb not null default '{}'::jsonb,
  comment text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint pdf_annotations_file_owner_fkey
    foreign key (file_id, user_id)
    references public.files (id, user_id)
    on delete cascade
);

create index if not exists idx_pdf_annotations_user_file_page
  on public.pdf_annotations (user_id, file_id, page_number);

drop trigger if exists trg_pdf_annotations_updated_at on public.pdf_annotations;
create trigger trg_pdf_annotations_updated_at
  before update on public.pdf_annotations
  for each row execute function public.set_updated_at();

-- Enable strict Row Level Security
alter table public.pdf_annotations enable row level security;

drop policy if exists "pdf_annotations_select_own" on public.pdf_annotations;
drop policy if exists "pdf_annotations_insert_own" on public.pdf_annotations;
drop policy if exists "pdf_annotations_update_own" on public.pdf_annotations;
drop policy if exists "pdf_annotations_delete_own" on public.pdf_annotations;

create policy "pdf_annotations_select_own"
  on public.pdf_annotations for select
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1 from public.files f
      where f.id = file_id and f.user_id = auth.uid()
    )
  );

create policy "pdf_annotations_insert_own"
  on public.pdf_annotations for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.files f
      where f.id = file_id and f.user_id = auth.uid()
    )
  );

create policy "pdf_annotations_update_own"
  on public.pdf_annotations for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.files f
      where f.id = file_id and f.user_id = auth.uid()
    )
  );

create policy "pdf_annotations_delete_own"
  on public.pdf_annotations for delete
  to authenticated
  using (user_id = auth.uid());
