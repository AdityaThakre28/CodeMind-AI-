# CodeMind AI

A AI codebase intelligence. Codebase intelligence and engineering assistant grounded in indexed repository source code with verifiable file and line-range citations.

## Repository Structure

```text
CodeMind AI/
├── apps/
│   ├── web/            # React + TypeScript + Vite + Tailwind CSS
│   ├── api/            # Node.js + Express + TypeScript API
│   └── worker/         # Background indexing worker
├── packages/
│   ├── shared/         # Shared TypeScript contracts and Zod schemas
│   └── config/         # Shared TypeScript configurations
├── docs/               # Product, design, architecture, and database docs
├── .env.example        # Environment variable template
└── pnpm-workspace.yaml
```

See [docs/README.md](docs/README.md) for the full documentation index.

## Prerequisites

- Node.js `>= 22.0.0`
- pnpm `>= 9.0.0`

## Local Setup

1. Install dependencies:

   ```powershell
   pnpm install
   ```

2. Create a local `.env` file from `.env.example` (never commit `.env`):

   ```powershell
   Copy-Item .env.example .env
   ```

3. Run all applications in development mode:

   ```powershell
   pnpm dev
   ```

   Or run each service individually:

   ```powershell
   pnpm dev:web
   pnpm dev:api
   pnpm dev:worker
   ```

4. Verify API health:

   ```powershell
   Invoke-RestMethod http://localhost:4000/health
   ```

## Verification Commands

```powershell
pnpm lint
pnpm typecheck
pnpm build
pnpm format:check
```
