# CodeMind AI — Project Audit & Development Roadmap

**Status:** Pre-implementation review
**Date:** 2026-12-01
**Purpose:** Record what exists today, what blocks implementation, and the agreed sequence of work.

---

## 1. Workspace audit

### 1.1 Current state

| Item | Finding |
|---|---|
| Repository | `F:\CodeMind AI` |
| Git repository | Initialised on branch `main`, **zero commits** |
| Tracked files | None (empty index) |
| Application code | **None** — no `package.json`, no source, no configs |
| Documentation | 8 Markdown files in `docs/`, including the retained roadmap |
| `.gitignore` | **Missing** |
| `.env.example` | **Missing** |
| Disk | 311 GB free on `F:` |

### 1.2 Files present

```text
F:\CodeMind AI\
├── .git\                      (empty repo, no commits)
└── docs\
    ├── README.md              1.5 KB  documentation index
    ├── prd.md                10.2 KB  product requirements, MVP scope, acceptance criteria
    ├── design.md              8.3 KB  design system, screens, component inventory
    ├── architecture.md        9.5 KB  modules, data flow, API surface, security
    ├── database.md           11.2 KB  schema, constraints, RLS, vector retrieval
    ├── implementation.md      8.6 KB  phases 0–6, conventions, testing strategy
    └── setup.md               5.8 KB  environment, OAuth, env vars, deploy checklist
```

### 1.3 What was changed during this audit

- Created `docs/` and moved all six required documents plus `README.md` into it.
- **Content was not edited.** MD5 checksums before and after the move are identical for all seven files, so no existing work was altered or lost.
- The previous folder `CodeMind-AI-Project-Docs\` was removed only because it became empty.
- This file (`docs/roadmap.md`) is new.

The move aligns the tree with the structure already specified in `implementation.md` §2, which requires `docs/prd.md`, `docs/design.md`, and so on. If the original folder name was intentional, the move is trivially reversible.

### 1.4 Documentation quality assessment

The existing baseline is strong and internally consistent. It is usable as a build contract without rewriting. Specifically:

- Scope is correctly bounded (P0 / P1 / deferred) and non-goals are explicit.
- Security posture is honest: read-only provider access, server-side tokens, no arbitrary code execution.
- The database design already accounts for pgvector, commit-SHA pinning, cascade deletion and RLS.
- `implementation.md` explicitly forbids one-shot whole-product generation and defines per-phase exit criteria.

The documents are written as engineering contracts, not marketing. Keep them that way.

### 1.5 Development environment (verified on this machine)

| Tool | Status |
|---|---|
| Node.js | `v24.16.0` — installed |
| npm | `11.13.0` — installed |
| pnpm | `12.15.0` — only via a bundled tool path; **not on the normal PowerShell PATH** |
| corepack | **Broken** (module resolution error) |
| Git | `2.56.1.windows.1` — installed |
| Python | `3.14.9` — installed |
| Supabase CLI | **Not installed** |
| `psql` | **Not installed** |
| GitHub CLI (`gh`) | **Not installed** |

Two environment defects need fixing before Phase 0:

1. **Git identity is malformed.** `user.email` is `adityathakre2004@gmailcom` — missing the `.` before `com`. Every commit would carry an invalid author address. Fix with `git config --global user.email`.
2. **pnpm availability.** `corepack enable` fails on this machine. Install pnpm directly (`npm install -g pnpm`) or reconsider the package manager choice.

---

## 2. Resolved architecture decisions and remaining decisions

The two architecture blockers from the initial audit are resolved by the product owner. These decisions are now reflected in `architecture.md`, `database.md`, and `implementation.md`.

### Approved decisions

| Decision | Approved baseline |
|---|---|
| Repository layout | pnpm monorepo: `apps/web`, `apps/api`, `apps/worker`, `packages/shared`, and `packages/config` |
| MVP AI providers | OpenAI adapters: GPT-class generation and `text-embedding-3-small` embeddings |
| Embedding dimension | 1536, matching `vector(1536)` in the database design |
| Provider extensibility | Internal provider interfaces; Gemini may be added later as a separate adapter. Gemini integration is not MVP scope. |
| Model identifier | Concrete GPT model ID remains configurable and must be selected before chat implementation; no exact model is prescribed here. |

### Remaining decision gates

These items are not blockers for Phase 0. Resolve each before the phase indicated; do not treat the suggested values as approved product requirements.

| # | Decision | Why it matters | Blocks |
|---|---|---|---|
| 1 | Authentication methods | Email/password, magic link, and OAuth have different UX and abuse exposure. | Phase 1 |
| 2 | GitHub OAuth scope | `repo` supports private repositories; `public_repo` limits MVP to public repositories and reduces access scope. | Phase 2 |
| 3 | Whether file bodies are stored | Storing them simplifies the file viewer but increases storage and retention obligations. | Phase 3 |
| 4 | Concrete indexing limits | Max file/repository size, file count, chunk size/overlap, retrieval count, and answer token budget bound cost. | Phase 3 |
| 5 | Multi-turn conversation memory | Including prior turns affects answer quality and per-question cost. | Phase 4 |
| 6 | Per-user quota / abuse policy | Needed before public exposure to control provider spend. | Phase 6 |
| 7 | API + worker hosting provider | Affects deploy configuration, secret handling, and worker process support. | Phase 6 |
| 8 | Log and content retention policy | Required before public launch, especially if source file bodies are stored. | Phase 6 |

Suggested starting values for unresolved product choices remain proposals only: `public_repo` for an initial public-only MVP; 1 MB per file, 2,000 files and 20 MB per repository; approximately 800-token chunks with 120-token overlap; up to 8 retrieved chunks and a 12k-token answer budget; no cross-turn memory beyond the latest exchange. Confirm or change these before their dependent phases.

---

## 3. Development roadmap

Sequenced so that every phase ends in something demonstrable. Phases map to `implementation.md`; the additions are the environment fixes and the decision gates.

### Phase 0 — Foundation (no product features)

- Fix git identity; install pnpm properly; scaffold the workspace layout.
- TypeScript strict mode, lint, format, env validation, `.gitignore`, `.env.example`.
- Web shell (Vite + React + Tailwind), API with `GET /health`, worker entry point that starts and idles.
- README with real run instructions.

**Exit:** all three processes start; `/health` returns 200; lint, typecheck and build pass; no secrets tracked.

### Phase 1 — Auth and workspace

Supabase project, sign-up/in/out, protected routes, profile bootstrap, RLS migrations.

**Exit:** two test accounts provably cannot read each other's rows.

### Phase 2 — GitHub integration

Server-side OAuth, encrypted token storage, repository listing, import, provider error handling.

**Exit:** a repository appears in the workspace with no token ever reaching the browser.

### Phase 3 — Indexing pipeline

Pinned-commit fetch, allowlist/ignore rules, secret screening, line-preserving chunking, batched embeddings, job state, retries.

**Exit:** a small repository reaches `ready` or `partial`; re-indexing the same commit creates no duplicate chunks.

### Phase 4 — Grounded chat

Repository-scoped RAG endpoint, untrusted-source prompt framing, citation validation against retrieved chunk IDs, message persistence, chat UI with source links.

**Exit:** test questions produce verifiable citations; unanswerable questions produce an uncertainty response, never invented file references.

### Phase 5 — Explorer and polish

File tree, viewer with line numbers, search, conversation history, responsive layout, complete empty/loading/error states, deletion and disconnect flows.

**Exit:** no dead controls, no placeholder data, every state reachable by hand.

### Phase 6 — Quality and controlled release

Authorization and RLS test suites, rate limits, timeouts, structured logs, cost ceilings, deployment of all three processes, production smoke test, privacy and terms pages.

**Exit:** production flow (connect → import → index → ask → open citation → delete) passes end to end.

### Suggested first commit boundary

Phase 0 only, as `implementation.md` §9 specifies. No GitHub, no RAG, no database work in the same change.

---

## 4. Risks this plan does not remove

- Embedding dimension mismatch remains the most likely first hard failure; decision #1 must be settled before the vector migration is written.
- A single worker process is fine initially but will serialise indexing under concurrent use; the DB-backed job table allows adding workers later without redesign.
- Citation validity is the product's core claim and the hardest part to test well. Budget real effort in Phase 4, not Phase 6.
