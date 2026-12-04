# CodeMind AI — Project Implementation Plan

**Document status:** Delivery plan v1.0  
**Approach:** Small, verifiable increments; build the working product loop before advanced AI features.

## 1. Delivery strategy

Build a modular monolith with a separate worker process from the same Node.js codebase. Implement and test one vertical slice at a time. Do not ask an agent to generate the entire product in one pass: large one-shot changes are difficult to review, debug, and maintain, and consume limited coding-agent usage.

Each phase must end with a working build, a short manual test, and a Git commit.

## 2. Proposed repository structure

```text
CodeMind-AI/
├── apps/
│   ├── web/                    # React + Vite frontend
│   ├── api/                    # Express API
│   └── worker/                 # Indexing worker entry point
├── packages/
│   ├── shared/                 # Shared types, schemas, API contracts
│   └── config/                 # Shared lint / TypeScript config
├── supabase/
│   ├── migrations/
│   └── seed.sql
├── docs/
│   ├── prd.md
│   ├── design.md
│   ├── architecture.md
│   ├── database.md
│   ├── implementation.md
│   ├── setup.md
│   └── roadmap.md
├── .github/
│   └── workflows/
├── .env.example
├── .gitignore
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

This pnpm monorepo layout is the approved repository structure; do not substitute a flat `client/`, `server/`, and `worker/` layout. Keep shared API contracts in `packages/shared`. The root README is the developer entry point; `docs/README.md` indexes the product and engineering documents.

## 3. Phase plan

### Phase 0 — Foundation
- Create repository structure and package scripts.
- Configure TypeScript, linting, formatting, and environment validation.
- Add a minimal web app, API health endpoint, and worker startup command.
- Add README and `.env.example`.
- Confirm clean install, typecheck, lint, and build.

**Exit criteria:** All three app processes start locally; `/health` responds; no secrets are committed.

### Phase 1 — Authentication and workspace
- Configure Supabase project and Auth.
- Implement sign-up, sign-in, sign-out, and protected routes.
- Add profile bootstrap and user-scoped workspace.
- Add RLS migrations and authorization tests.

**Exit criteria:** Two test accounts cannot access each other's data.

### Phase 2 — GitHub integration
- Register GitHub OAuth app.
- Implement server-side OAuth flow and secure token storage.
- List repositories and show repository metadata.
- Import selected repository as a user-owned record.
- Handle revoked permissions and provider errors.

**Exit criteria:** User can connect GitHub, select a repository, and see it in the workspace without exposing an access token to the browser.

### Phase 3 — Indexing pipeline
- Implement repository tree/content retrieval at a pinned commit SHA.
- Implement allowlist, ignore rules, size caps, binary detection, and secret screening.
- Implement line-preserving extraction and chunking.
- Implement the embedding provider interface with the OpenAI `text-embedding-3-small` adapter and bounded batch generation; persist the model identifier and 1536-dimensional vectors.
- Store files, chunks, and indexing jobs.
- Add retry, partial failure, and status UI.

**Exit criteria:** A small test repository reaches `ready` or `partial`; repeated indexing of the same commit does not duplicate chunks.

### Phase 4 — Grounded codebase chat
- Add repository-scoped chat endpoint.
- Generate query embeddings and retrieve relevant chunks.
- Build prompt with strict untrusted-source handling.
- Generate model response through the provider interface using the configured OpenAI GPT-class model; keep the concrete model name configurable and do not couple chat services to the OpenAI SDK.
- Validate citations against retrieved chunk IDs.
- Persist conversations and messages.
- Build chat UI with source links and uncertainty states.

**Exit criteria:** A set of test questions produces relevant, verifiable citations; unsupported questions do not produce fabricated file references.

### Phase 5 — Repository explorer and polish
- File tree, file viewer, line numbers, language labels.
- Search and conversation history.
- Responsive layout, empty/loading/error states.
- Accessibility and keyboard checks.
- Deletion and disconnect flows.

**Exit criteria:** Core workflow is usable without placeholder controls or dead navigation.

### Phase 6 — Quality and controlled release
- Unit and integration tests.
- Authorization / RLS tests.
- Rate limits, timeouts, structured logs, and cost controls.
- Deploy frontend, API, worker, and database migrations.
- Smoke test production OAuth, import, indexing, Q&A, and deletion.
- Add privacy / terms pages before public launch.

**Exit criteria:** Release checklist passes and known limitations are documented.

## 4. Engineering conventions

- TypeScript strict mode.
- Validate all external inputs with Zod or equivalent.
- Keep route handlers thin; business logic belongs in services.
- Provider integrations belong behind interfaces. MVP implements OpenAI adapters only: GPT-class generation and `text-embedding-3-small` embeddings (1536 dimensions); keep provider SDKs behind those adapters so Gemini can be added later without changing product services.
- Use async jobs for indexing; never hold an HTTP request open for full repository indexing.
- Use database migrations for schema changes.
- Use stable error codes and safe user-facing messages.
- Do not log tokens, secrets, or full source files.
- Add tests for authorization, chunk line ranges, citation validation, and idempotency.
- Keep components focused; avoid giant page components and duplicated API logic.

## 5. Development milestones and commits

Suggested commit sequence:

1. `chore: initialize monorepo and tooling`
2. `feat: add web app shell and api health check`
3. `feat: add supabase authentication`
4. `feat: add github oauth and repository listing`
5. `feat: add repository import and metadata`
6. `feat: add asynchronous indexing pipeline`
7. `feat: add code chunking and embeddings`
8. `feat: add repository grounded chat`
9. `feat: validate and render source citations`
10. `feat: add repository explorer`
11. `test: add authorization and indexing coverage`
12. `chore: add deployment configuration and docs`

Commit only after the corresponding phase passes its checks.

## 6. Testing strategy

| Layer | Tests |
|---|---|
| Unit | Ignore rules, file classification, chunk boundaries, line mapping, prompt construction, citation validation |
| API integration | Auth required, ownership checks, repository import, chat validation, deletion |
| Database | RLS isolation, constraints, cascade deletion, vector retrieval scope |
| Worker | Retry behavior, idempotency, partial failure, rate-limit handling |
| UI | Authentication states, import flow, indexing states, citations, responsive navigation |
| End-to-end | Connect → import → index → ask → open citation → delete |

Use synthetic public test repositories or fixtures. Do not use private user repositories in automated test fixtures.

## 7. Definition of done

A feature is complete only when:
- It works end-to-end in the intended user flow.
- Loading, empty, success, and failure states are handled.
- Authorization is enforced server-side.
- Inputs are validated and errors are safe.
- Tests cover important behavior and regressions.
- UI follows `design.md`.
- Documentation and environment examples are updated.
- No fake data, dead buttons, placeholder links, or unimplemented claims remain.

## 8. Hermes Agent working protocol

Use Hermes Agent as an implementation assistant with a bounded task at a time.

For every task:
1. Ask it to read `prd.md`, `design.md`, `architecture.md`, `database.md`, and `implementation.md`.
2. State the exact phase and files it may change.
3. Ask it to inspect the existing code before editing.
4. Require a short plan before implementation.
5. Require it to preserve existing working behavior.
6. Require it to run lint, typecheck, tests, and build relevant to the change.
7. Ask for a summary of files changed, commands run, test results, known issues, and next step.
8. Review the diff and commit only after checks pass.

Do not allow the agent to replace the whole codebase, silently change the stack, invent environment values, expose secrets, or claim tests passed without running them.

## 9. First implementation task

Start with Phase 0 only. Do not implement GitHub, RAG, or the database in the same task.

**Task brief:** “Read the project documents. Inspect the empty/current repository. Implement only the monorepo foundation, TypeScript/tooling configuration, minimal React/Vite web shell, Express `/health` endpoint, worker entry point, `.gitignore`, and `.env.example`. Do not add fake dashboards or mock repository data. Run install, lint, typecheck, and build; report exact results. Stop after Phase 0.”
