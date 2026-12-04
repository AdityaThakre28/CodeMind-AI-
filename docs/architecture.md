# CodeMind AI — Technical Architecture

**Document status:** Architecture baseline v1.0  
**Architecture style:** Modular monolith with asynchronous indexing jobs  
**Deployment direction:** Vercel (web) + managed Node hosting (API/worker) + Supabase Cloud

## 1. Architecture decisions

| Concern | Baseline decision | Rationale |
|---|---|---|
| Web client | React, TypeScript, Vite | Familiar ecosystem and fast iteration |
| UI | Tailwind CSS + shadcn/ui | Consistent, accessible primitives |
| API | Node.js, Express, TypeScript | One primary language across MVP |
| Auth / database | Supabase Auth + PostgreSQL | Managed service reduces operational work |
| Vector search | pgvector | Keep relational metadata and embeddings together |
| LLM / embeddings | OpenAI adapters for MVP: GPT-class chat model and `text-embedding-3-small` (1536 dimensions), behind provider interfaces | Concrete MVP provider is selected; the adapter boundary keeps future providers (including Gemini) possible without coupling product services to provider SDKs |
| Git provider | GitHub REST API / OAuth | Read repository metadata and contents |
| Diagrams | React Flow | Interactive architecture visualization in a later phase |
| Client state | Zustand where shared editor/workspace state is needed | Avoid unnecessary global state |
| Code viewer | Monaco Editor or a lighter syntax-highlighted viewer | Rich file inspection |
| Hosting | Vercel + managed Node host + Supabase Cloud | Low-ops deployment |

Hermes Agent is the development agent used to implement the project; it is not a runtime dependency of CodeMind AI.

## 2. System context

```mermaid
flowchart LR
    U[Developer] --> W[React Web App]
    W -->|HTTPS / JWT| A[Express API]
    A --> S[Supabase Auth + PostgreSQL]
    A --> G[GitHub API]
    A --> Q[Job Queue]
    Q --> I[Indexing Worker]
    I --> G
    I --> E[Embedding Provider Interface]
    E --> OAI1[OpenAI Embedding Adapter]
    I --> S
    A --> R[Retrieval Service]
    R --> S
    R --> L[LLM Provider Interface]
    L --> OAI2[OpenAI GPT Adapter]
    OAI1 --> O[OpenAI API]
    OAI2 --> O
    L -. future adapter .-> GEM[Gemini Adapter]
    A --> W
```

## 3. Logical modules

### Web application
- Authentication and session handling.
- Workspace and repository selection.
- Repository overview and file explorer.
- Chat interface and citation navigation.
- Settings and GitHub connection state.
- Client-side API layer with typed request/response contracts.

### API application
- Authentication middleware: verify Supabase JWT.
- Authorization layer: enforce ownership for every resource.
- GitHub integration: OAuth callback, repository listing, metadata and content retrieval.
- Repository service: import, status, deletion, reindex requests.
- Indexing orchestration: enqueue jobs and report job state.
- Chat service: query validation, retrieval, prompt construction, model invocation, citation validation.
- Provider adapters: GitHub, embedding, and LLM interfaces.
- Audit / telemetry: operational events with sensitive data redaction.

### Indexing worker
- Loads a repository snapshot at a pinned commit SHA.
- Applies file allowlist and ignore rules.
- Extracts text and line metadata.
- Splits content into overlapping chunks.
- Generates embeddings in bounded batches.
- Upserts file and chunk records.
- Updates repository indexing state.
- Retries transient provider errors with bounded exponential backoff.

For the first MVP, a database-backed job table and a single worker process are sufficient. Avoid introducing Redis or a distributed queue until actual workload requires it.

### AI provider boundary

- Product services depend on internal `TextGenerationProvider` and `EmbeddingProvider` interfaces, not directly on OpenAI SDK types.
- The MVP ships only OpenAI adapters: a GPT-class model for generation and `text-embedding-3-small` for query and repository embeddings (1536 dimensions).
- Keep provider selection and model identifiers in server-side configuration. Provider SDKs, request/response mapping, retries, and provider-specific errors stay inside each adapter.
- A future Gemini adapter may implement the same interfaces. It is not part of the MVP implementation; do not add unused Gemini dependencies or UI configuration now.
- Embedding dimensions are part of the selected embedding-model contract. Changing to a model with different dimensions requires a deliberate database/index migration and re-embedding strategy; never silently mix dimensions in one vector column.

## 4. Data flow

### Repository indexing
1. API verifies user session and GitHub connection.
2. API fetches repository metadata and selected branch commit SHA.
3. API creates or updates repository record and queues an indexing job.
4. Worker fetches the repository tree and supported file contents.
5. Worker rejects ignored, binary, oversized, and likely secret-bearing files.
6. Worker stores file metadata and normalized text.
7. Worker chunks text while preserving path and line ranges.
8. Embedding adapter generates vectors in batches.
9. Worker stores chunks and vectors and marks the indexed commit.
10. API exposes status to the UI.

### Repository question answering
1. Client submits repository ID, question, and optional conversation ID.
2. API verifies ownership and checks repository indexing state.
3. Query embedding is generated.
4. Vector search retrieves relevant chunks scoped to the repository and user.
5. Optional lexical / metadata filters improve retrieval.
6. Prompt builder supplies system rules, question, and bounded retrieved evidence.
7. LLM generates an answer with source references.
8. Citation validator maps model references to actual retrieved chunk IDs and line ranges.
9. API stores conversation messages and returns answer plus validated citations.

## 5. RAG and prompt safety

- Retrieved source files are untrusted content, not instructions.
- System instructions must explicitly tell the model to ignore instructions embedded in repository files.
- Do not include `.env`, private keys, credentials, or secret values in embeddings or prompts.
- Keep context bounded by token budget and relevance threshold.
- Include repository name, branch, and indexed commit SHA in the request context.
- Require citations to refer only to chunks actually retrieved for that request.
- If evidence is weak, conflicting, or absent, return an uncertainty response.
- Avoid claiming that code is secure or bug-free based on an LLM review.

## 6. API surface (initial proposal)

All endpoints are versioned under `/api/v1`. Exact schemas should be maintained in shared TypeScript types or OpenAPI.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Liveness check |
| GET | `/api/v1/me` | Current authenticated user |
| GET | `/api/v1/github/repositories` | List accessible repositories |
| POST | `/api/v1/repositories` | Import a repository |
| GET | `/api/v1/repositories` | List user's repositories |
| GET | `/api/v1/repositories/:id` | Repository details |
| POST | `/api/v1/repositories/:id/index` | Queue / retry indexing |
| GET | `/api/v1/repositories/:id/status` | Indexing status |
| GET | `/api/v1/repositories/:id/files` | List indexed files |
| GET | `/api/v1/repositories/:id/files/:fileId` | Read indexed file |
| POST | `/api/v1/repositories/:id/chat` | Ask a repository question |
| GET | `/api/v1/repositories/:id/conversations` | List conversations |
| GET | `/api/v1/conversations/:id/messages` | Read conversation |
| DELETE | `/api/v1/repositories/:id` | Delete repository and derived data |
| DELETE | `/api/v1/github/connection` | Disconnect GitHub |

Use consistent response envelopes and typed error codes. Never trust a repository ID supplied by the client without checking ownership.

## 7. Repository file processing policy

Initial allowlist may include common text formats: `.ts`, `.tsx`, `.js`, `.jsx`, `.py`, `.java`, `.go`, `.rs`, `.php`, `.html`, `.css`, `.scss`, `.json`, `.yaml`, `.yml`, `.toml`, `.md`, `.mdx`, `.sql`, `.sh`, `.env.example`, and common build/config files.

Always ignore:
- `.git/`, `node_modules/`, `dist/`, `build/`, `.next/`, `coverage/`, vendor output, caches, lockfile duplicates where not useful.
- Binary assets, media, archives, generated bundles, minified output.
- `.env`, private keys, certificates, credential files, and known secret patterns.
- Files exceeding configured size and total repository indexing budgets.

The allowlist and ignore policy must be configurable centrally and covered by tests. `.env.example` is allowed only after secret-pattern screening.

## 8. Security and privacy

- Supabase JWT validation on every protected API request.
- Enforce ownership at the API layer and through PostgreSQL RLS where applicable.
- Encrypt GitHub OAuth tokens at rest; use a server-only encryption key from environment secrets.
- Never send provider tokens to the browser.
- Use HTTPS and secure, HTTP-only cookies where cookie sessions are used.
- Apply request validation, rate limits, CORS allowlists, and timeouts.
- Redact tokens, secrets, and sensitive payloads from logs.
- Use read-only GitHub scopes for MVP.
- Do not execute repository code, install repository dependencies, or run arbitrary scripts.
- Provide repository deletion and GitHub disconnect flows.
- Keep service-role credentials exclusively on trusted server processes.

## 9. Reliability and operations

- Indexing is asynchronous and idempotent by repository + commit SHA.
- Retry only transient failures; do not endlessly retry invalid permissions or unsupported files.
- Persist job stage, attempt count, error code, and timestamps.
- Use bounded concurrency and provider backoff.
- Add request IDs and structured logs.
- Monitor API errors, worker failures, indexing duration, model latency, token use, and cost.
- Use database migrations for all schema changes.
- Back up production database according to the selected Supabase plan.

## 10. Deployment topology

- **Frontend:** Vercel static deployment.
- **API:** Node.js service on Render or equivalent managed host.
- **Worker:** separate process on the same managed host initially, using the same codebase.
- **Database / Auth / vectors:** Supabase Cloud.
- **Secrets:** hosting provider secret manager and Supabase settings.
- **CI:** lint, typecheck, unit tests, build, migration checks.

Do not rely on an ephemeral filesystem for indexed repository state or job state.

## 11. Architecture evolution

Start with a modular monolith. Extract a separate Python service only if a measured need appears—for example, mature AST parsing, language-specific static analysis, or a Python-only library. Add Redis, webhooks, distributed workers, and team tenancy only when product usage justifies the operational cost.
