# CodeMind AI — Database Design

**Document status:** Database baseline v1.0  
**Database:** Supabase PostgreSQL with pgvector  
**Schema:** `public` for application tables; secrets remain outside client-readable tables.

## 1. Design principles

- Every user-owned record has an explicit owner or is reachable through an owner-checked parent.
- Use UUID primary keys for internal records.
- Preserve provider identifiers separately from internal IDs.
- Record repository branch and commit SHA so answers can be tied to an indexed snapshot.
- Keep raw secrets and OAuth tokens out of client-readable tables.
- Store embeddings with model name and dimensions so model changes can be migrated safely.
- Use migrations as the source of truth; do not make undocumented dashboard-only schema changes.

## 2. Entity relationship overview

```mermaid
erDiagram
    profiles ||--o{ github_connections : owns
    profiles ||--o{ repositories : owns
    repositories ||--o{ repository_files : contains
    repository_files ||--o{ code_chunks : splits_into
    repositories ||--o{ indexing_jobs : has
    repositories ||--o{ conversations : has
    conversations ||--o{ messages : contains
    messages ||--o{ message_citations : references
    code_chunks ||--o{ message_citations : cited_by

    profiles {
      uuid id PK
      text display_name
      timestamptz created_at
    }
    github_connections {
      uuid id PK
      uuid user_id FK
      text provider_user_id
      text encrypted_access_token
      timestamptz created_at
    }
    repositories {
      uuid id PK
      uuid user_id FK
      text provider_repo_id
      text full_name
      text default_branch
      text indexed_commit_sha
      text indexing_status
    }
    repository_files {
      uuid id PK
      uuid repository_id FK
      text path
      text blob_sha
      text language
    }
    code_chunks {
      uuid id PK
      uuid repository_id FK
      uuid file_id FK
      int start_line
      int end_line
      vector embedding
    }
    indexing_jobs {
      uuid id PK
      uuid repository_id FK
      text status
      text stage
    }
    conversations {
      uuid id PK
      uuid repository_id FK
      uuid user_id FK
      text title
    }
    messages {
      uuid id PK
      uuid conversation_id FK
      text role
      text content
    }
    message_citations {
      uuid id PK
      uuid message_id FK
      uuid chunk_id FK
    }
```

## 3. Tables

### `profiles`
- `id uuid primary key references auth.users(id) on delete cascade`
- `display_name text`
- `avatar_url text`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

### `github_connections`
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references profiles(id) on delete cascade`
- `provider text not null default 'github'`
- `provider_user_id text not null`
- `provider_username text`
- `encrypted_access_token text not null`
- `token_key_version text not null`
- `scopes text[]`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- Unique: `(user_id, provider, provider_user_id)`

**Security:** This table must not be readable by the browser role. Prefer a server-only schema or tightly restricted RLS. Encryption/decryption happens only in the API/worker using a server-side key. Never store plaintext OAuth tokens.

### `repositories`
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references profiles(id) on delete cascade`
- `provider text not null default 'github'`
- `provider_repo_id text not null`
- `owner_login text not null`
- `name text not null`
- `full_name text not null`
- `description text`
- `html_url text`
- `visibility text`
- `default_branch text`
- `head_commit_sha text`
- `indexed_commit_sha text`
- `indexing_status text not null default 'not_indexed'`
- `last_indexed_at timestamptz`
- `file_count integer not null default 0`
- `chunk_count integer not null default 0`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- Unique: `(user_id, provider, provider_repo_id)`
- Check: `indexing_status in ('not_indexed','queued','indexing','ready','partial','failed')`

### `repository_files`
- `id uuid primary key default gen_random_uuid()`
- `repository_id uuid not null references repositories(id) on delete cascade`
- `path text not null`
- `blob_sha text`
- `language text`
- `extension text`
- `size_bytes bigint not null default 0`
- `content_text text` — optional for MVP; if stored, protect with RLS and retention policy.
- `content_hash text`
- `status text not null default 'indexed'`
- `skip_reason text`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- Unique: `(repository_id, path)`
- Check: `status in ('indexed','skipped','failed')`

If file contents are stored, they are private repository data. Apply the same ownership checks as repository metadata. A later version may move large file bodies to private object storage.

### `code_chunks`
- `id uuid primary key default gen_random_uuid()`
- `repository_id uuid not null references repositories(id) on delete cascade`
- `file_id uuid not null references repository_files(id) on delete cascade`
- `chunk_index integer not null`
- `content text not null`
- `start_line integer not null`
- `end_line integer not null`
- `token_count integer`
- `embedding vector(1536)` — MVP uses OpenAI `text-embedding-3-small` (1536 dimensions). Any future model with another dimension requires a deliberate schema/index migration and re-embedding; do not mix dimensions in this column.
- `embedding_model text not null`
- `content_hash text not null`
- `created_at timestamptz not null default now()`
- Unique: `(file_id, chunk_index)`
- Check: `start_line >= 1 and end_line >= start_line`

The MVP model and dimension are decided: OpenAI `text-embedding-3-small`, 1536 dimensions. Keep the embedding adapter provider-agnostic, but changing providers/models later is a data migration: verify dimensions, update the vector column and index together where needed, and re-embed existing chunks before enabling retrieval on the new model. Persist the exact embedding model identifier on every chunk.

### `indexing_jobs`
- `id uuid primary key default gen_random_uuid()`
- `repository_id uuid not null references repositories(id) on delete cascade`
- `requested_by uuid not null references profiles(id) on delete cascade`
- `target_commit_sha text not null`
- `status text not null default 'queued'`
- `stage text`
- `attempt_count integer not null default 0`
- `files_discovered integer not null default 0`
- `files_processed integer not null default 0`
- `chunks_created integer not null default 0`
- `error_code text`
- `error_message text`
- `started_at timestamptz`
- `finished_at timestamptz`
- `created_at timestamptz not null default now()`
- Check: `status in ('queued','running','succeeded','partial','failed','cancelled')`

### `conversations`
- `id uuid primary key default gen_random_uuid()`
- `repository_id uuid not null references repositories(id) on delete cascade`
- `user_id uuid not null references profiles(id) on delete cascade`
- `title text`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

### `messages`
- `id uuid primary key default gen_random_uuid()`
- `conversation_id uuid not null references conversations(id) on delete cascade`
- `role text not null`
- `content text not null`
- `model_provider text`
- `model_name text`
- `input_tokens integer`
- `output_tokens integer`
- `latency_ms integer`
- `created_at timestamptz not null default now()`
- Check: `role in ('user','assistant','system')`

Do not expose system messages to normal conversation UI.

### `message_citations`
- `id uuid primary key default gen_random_uuid()`
- `message_id uuid not null references messages(id) on delete cascade`
- `chunk_id uuid not null references code_chunks(id) on delete cascade`
- `created_at timestamptz not null default now()`
- Unique: `(message_id, chunk_id)`

A citation response should derive path and line ranges by joining the cited chunk to its file. Do not trust model-generated path or line values.

## 4. Indexes

Create indexes for:
- `repositories(user_id, updated_at desc)`
- `repositories(user_id, provider, provider_repo_id)` unique
- `repository_files(repository_id, path)` unique
- `code_chunks(repository_id, file_id)`
- `indexing_jobs(repository_id, created_at desc)`
- `conversations(user_id, repository_id, updated_at desc)`
- `messages(conversation_id, created_at)`
- Vector index on `code_chunks.embedding` using an operator class appropriate to the chosen distance metric and pgvector version.

For cosine distance, use a pgvector cosine operator class (for example, `vector_cosine_ops`) and verify the index method and query operator are compatible.

## 5. Row-level security

Enable RLS on all user-facing tables. Policies should authorize access through the owning repository or conversation.

- `profiles`: user can read/update only their own profile.
- `repositories`: `user_id = auth.uid()`.
- `repository_files`: exists a parent repository where `repositories.id = repository_id and repositories.user_id = auth.uid()`.
- `code_chunks`: same parent repository ownership condition.
- `indexing_jobs`: same parent repository ownership condition; writes should normally be server-only.
- `conversations`: `user_id = auth.uid()` and parent repository belongs to the same user.
- `messages`: parent conversation belongs to `auth.uid()`.
- `message_citations`: parent message's conversation belongs to `auth.uid()`.

`github_connections` must be server-only. Do not grant browser access to encrypted tokens. The API may use a service role only after verifying the caller's JWT and ownership. Service-role access bypasses RLS, so every server query must enforce authorization explicitly.

## 6. Vector retrieval function

Implement a database function such as `match_code_chunks` that:
- Accepts query embedding, repository ID, result limit, and optional similarity threshold.
- Restricts results to the requested repository.
- Ensures the calling user owns the repository, or is invoked only by a server function that has already performed strict ownership checks.
- Returns chunk ID, file ID, content, path, start/end lines, and similarity.
- Uses a parameterized query and a bounded result limit.

Never expose a cross-user vector search function without ownership enforcement.

## 7. Deletion and retention

Deleting a repository cascades to files, chunks, jobs, conversations, messages, and citations. Confirm the deletion in the UI. Disconnecting GitHub removes or disables the provider credential but should not silently delete imported repository data. Define a retention policy for logs and any stored source content before public launch.

## 8. Migration and validation checklist

- Enable `pgvector` extension.
- Create tables, constraints, and indexes through versioned migrations.
- Enable and test RLS policies with two separate test users.
- Confirm a user cannot read another user's repository, files, chunks, jobs, conversations, or citations.
- Confirm service-role API paths perform explicit ownership checks.
- Verify embedding dimension and distance metric against the actual provider.
- Test cascade deletion and token revocation.
- Seed only synthetic development data; never seed real secrets or private repositories.
