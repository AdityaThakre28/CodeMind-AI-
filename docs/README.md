# CodeMind AI — Project Documentation

This folder contains the product and engineering baseline for CodeMind AI, an AI-powered codebase intelligence and engineering assistant.

## Documents

| File | Purpose |
|---|---|
| `prd.md` | Product vision, users, scope, requirements, success measures |
| `design.md` | UX principles, visual system, screens, components, accessibility |
| `architecture.md` | System design, modules, data flows, API, security, deployment |
| `database.md` | PostgreSQL entities, constraints, vector retrieval, RLS |
| `implementation.md` | Phased build plan, repository structure, testing, agent workflow |
| `setup.md` | Windows/PowerShell setup, services, environment, Git, deployment checklist |
| `roadmap.md` | Workspace audit, resolved decisions, remaining decision gates, phased roadmap |

## How to use these documents

Treat these files as the shared source of truth for implementation. Read them before changing architecture or product scope. When a decision changes, update the relevant document in the same pull request.

## Baseline technology direction

- Frontend: React + TypeScript + Vite
- UI: Tailwind CSS + shadcn/ui
- Backend: Node.js + Express + TypeScript
- Data/auth: Supabase PostgreSQL + Auth + pgvector
- AI: OpenAI GPT-class generation and `text-embedding-3-small` (1536 dimensions) for the MVP, behind provider adapters; Gemini is a possible future adapter, not an MVP dependency
- Repository provider: GitHub API
- Hosting: Vercel + managed Node hosting

These are the approved starting assumptions for the MVP, not a claim that implementation already exists. The concrete GPT model identifier, OAuth callback URLs, and deployment settings are configured during setup; embedding dimensions are fixed at 1536 for the approved OpenAI embedding model.
