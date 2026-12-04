-- Phase 3: Repository files, code chunks (pgvector 1536), and indexing jobs
-- Requires 0001_initial_schema.sql and 0002_github_and_repositories.sql.

set search_path to public, extensions;

create table if not exists public.repository_files (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories(id) on delete cascade,
  path text not null,
  blob_sha text,
  language text,
  extension text,
  size_bytes bigint not null default 0,
  content_text text,
  content_hash text,
  status text not null default 'indexed'
    check (status in ('indexed', 'skipped', 'failed')),
  skip_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (repository_id, path)
);

drop trigger if exists set_repository_files_updated_at on public.repository_files;
create trigger set_repository_files_updated_at
  before update on public.repository_files
  for each row
  execute function public.set_updated_at();

create table if not exists public.code_chunks (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories(id) on delete cascade,
  file_id uuid not null references public.repository_files(id) on delete cascade,
  chunk_index integer not null,
  content text not null,
  start_line integer not null,
  end_line integer not null,
  token_count integer,
  embedding vector(1536),
  embedding_model text not null,
  content_hash text not null,
  created_at timestamptz not null default now(),
  unique (file_id, chunk_index),
  check (start_line >= 1 and end_line >= start_line)
);

create index if not exists idx_code_chunks_repo_file
  on public.code_chunks (repository_id, file_id);

create index if not exists idx_code_chunks_embedding
  on public.code_chunks
  using hnsw (embedding vector_cosine_ops);

create table if not exists public.indexing_jobs (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  target_commit_sha text not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'partial', 'failed', 'cancelled')),
  stage text,
  attempt_count integer not null default 0,
  files_discovered integer not null default 0,
  files_processed integer not null default 0,
  chunks_created integer not null default 0,
  error_code text,
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_indexing_jobs_repo_created
  on public.indexing_jobs (repository_id, created_at desc);

alter table public.repository_files enable row level security;
alter table public.code_chunks enable row level security;
alter table public.indexing_jobs enable row level security;

drop policy if exists "repository_files_select_own" on public.repository_files;
create policy "repository_files_select_own"
  on public.repository_files
  for select
  to authenticated
  using (
    exists (
      select 1 from public.repositories r
      where r.id = repository_id and r.user_id = auth.uid()
    )
  );

drop policy if exists "code_chunks_select_own" on public.code_chunks;
create policy "code_chunks_select_own"
  on public.code_chunks
  for select
  to authenticated
  using (
    exists (
      select 1 from public.repositories r
      where r.id = repository_id and r.user_id = auth.uid()
    )
  );

drop policy if exists "indexing_jobs_select_own" on public.indexing_jobs;
create policy "indexing_jobs_select_own"
  on public.indexing_jobs
  for select
  to authenticated
  using (
    exists (
      select 1 from public.repositories r
      where r.id = repository_id and r.user_id = auth.uid()
    )
  );
