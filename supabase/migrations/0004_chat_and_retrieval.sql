-- Phase 4: Conversations, messages, citations, RLS, and vector retrieval RPC
-- Requires 0001, 0002, and 0003 migrations.

set search_path to public, extensions;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_conversations_user_repo_updated
  on public.conversations (user_id, repository_id, updated_at desc);

drop trigger if exists set_conversations_updated_at on public.conversations;
create trigger set_conversations_updated_at
  before update on public.conversations
  for each row
  execute function public.set_updated_at();

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  model_provider text,
  model_name text,
  input_tokens integer,
  output_tokens integer,
  latency_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation_created
  on public.messages (conversation_id, created_at);

create table if not exists public.message_citations (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  chunk_id uuid not null references public.code_chunks(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (message_id, chunk_id)
);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_citations enable row level security;

drop policy if exists "conversations_all_own" on public.conversations;
create policy "conversations_all_own"
  on public.conversations
  for all
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1 from public.repositories r
      where r.id = repository_id and r.user_id = auth.uid()
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.repositories r
      where r.id = repository_id and r.user_id = auth.uid()
    )
  );

drop policy if exists "messages_select_own" on public.messages;
create policy "messages_select_own"
  on public.messages
  for select
  to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = auth.uid()
    )
  );

drop policy if exists "messages_insert_own" on public.messages;
create policy "messages_insert_own"
  on public.messages
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = auth.uid()
    )
  );

drop policy if exists "message_citations_select_own" on public.message_citations;
create policy "message_citations_select_own"
  on public.message_citations
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
      where m.id = message_id and c.user_id = auth.uid()
    )
  );

create or replace function public.match_code_chunks(
  query_embedding vector(1536),
  target_repository_id uuid,
  match_count integer default 8,
  similarity_threshold double precision default 0.15
)
returns table (
  chunk_id uuid,
  file_id uuid,
  path text,
  content text,
  start_line integer,
  end_line integer,
  similarity double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select
    c.id as chunk_id,
    c.file_id,
    f.path,
    c.content,
    c.start_line,
    c.end_line,
    1 - (c.embedding <=> query_embedding) as similarity
  from public.code_chunks c
  join public.repository_files f on f.id = c.file_id
  where c.repository_id = target_repository_id
    and c.embedding is not null
    and (
      auth.uid() is null
      or exists (
        select 1 from public.repositories r
        where r.id = target_repository_id and r.user_id = auth.uid()
      )
    )
    and 1 - (c.embedding <=> query_embedding) >= similarity_threshold
  order by c.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 20);
$$;
