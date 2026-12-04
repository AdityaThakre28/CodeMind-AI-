-- Phase 2: GitHub connections (server-only) and user repositories with RLS

create table if not exists public.github_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null default 'github',
  provider_user_id text not null,
  provider_username text,
  encrypted_access_token text not null,
  token_key_version text not null default 'v1',
  scopes text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider, provider_user_id)
);

drop trigger if exists set_github_connections_updated_at on public.github_connections;
create trigger set_github_connections_updated_at
  before update on public.github_connections
  for each row
  execute function public.set_updated_at();

-- Strictly server-only: enable RLS with no browser-accessible policies.
alter table public.github_connections enable row level security;

create table if not exists public.repositories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null default 'github',
  provider_repo_id text not null,
  owner_login text not null,
  name text not null,
  full_name text not null,
  description text,
  html_url text,
  visibility text,
  default_branch text,
  head_commit_sha text,
  indexed_commit_sha text,
  indexing_status text not null default 'not_indexed'
    check (indexing_status in ('not_indexed', 'queued', 'indexing', 'ready', 'partial', 'failed')),
  last_indexed_at timestamptz,
  file_count integer not null default 0,
  chunk_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider, provider_repo_id)
);

create index if not exists idx_repositories_user_updated
  on public.repositories (user_id, updated_at desc);

drop trigger if exists set_repositories_updated_at on public.repositories;
create trigger set_repositories_updated_at
  before update on public.repositories
  for each row
  execute function public.set_updated_at();

alter table public.repositories enable row level security;

drop policy if exists "repositories_select_own" on public.repositories;
create policy "repositories_select_own"
  on public.repositories
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "repositories_insert_own" on public.repositories;
create policy "repositories_insert_own"
  on public.repositories
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "repositories_update_own" on public.repositories;
create policy "repositories_update_own"
  on public.repositories
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "repositories_delete_own" on public.repositories;
create policy "repositories_delete_own"
  on public.repositories
  for delete
  to authenticated
  using (user_id = auth.uid());
