# CodeMind AI — Local Setup & Environment Guide

**Document status:** Setup baseline v1.0  
**Primary development environment:** Windows 11, PowerShell  
**Runtime approach:** Hosted Supabase and hosted AI APIs; no local LLM or heavy Docker dependency required for the MVP.

## 1. Prerequisites

Install and verify:

- Git for Windows
- Node.js LTS (use the version required by the repository's `engines` field)
- pnpm (if the repository uses the proposed pnpm workspace)
- VS Code or another editor
- GitHub account
- Supabase account and project
- API key for the selected embedding and LLM provider

Check versions in PowerShell:

```powershell
git --version
node --version
npm --version
```

If the project uses pnpm:

```powershell
corepack enable
pnpm --version
```

## 2. Clone the repository

```powershell
git clone https://github.com/<your-username>/CodeMind-AI.git
cd CodeMind-AI
```

If the repository already exists locally, open PowerShell in the project folder instead of cloning again.

## 3. Install dependencies

For a pnpm monorepo:

```powershell
pnpm install
```

Use the package manager and lockfile already committed to the repository. Do not mix npm, pnpm, and yarn lockfiles.

## 4. Configure Supabase

1. Create a Supabase project.
2. Enable the required Auth provider(s).
3. Enable the `vector` extension (pgvector) in the database.
4. Configure redirect URLs for local development and the deployed web app.
5. Apply SQL migrations from `supabase/migrations/`.
6. Review RLS policies before using real repository data.

Keep the Supabase service-role key on the server only. The browser may use the Supabase project URL and anon/publishable key, protected by RLS.

## 5. Configure GitHub OAuth

1. Create a GitHub OAuth App in GitHub Developer Settings.
2. Set the local callback URL to the API callback route implemented by the project.
3. Add the deployed callback URL before production release.
4. Configure the minimum permissions needed for listing repositories and reading repository contents.
5. Store the client secret only in the API environment.

The exact callback URL must match the route implemented in the code. Do not guess or paste a frontend URL into the callback field.

## 6. Environment variables

Create local environment files from `.env.example`. Keep actual `.env` files untracked.

Illustrative variable names (the implementation should validate the exact names it uses):

```dotenv
# Web
VITE_API_BASE_URL=http://localhost:4000

# API
NODE_ENV=development
PORT=4000
WEB_ORIGIN=http://localhost:5173
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_CALLBACK_URL=http://localhost:4000/api/v1/github/callback
TOKEN_ENCRYPTION_KEY=
LLM_PROVIDER=
LLM_API_KEY=
LLM_MODEL=
EMBEDDING_PROVIDER=
EMBEDDING_API_KEY=
EMBEDDING_MODEL=
```

Important:
- Never commit real values.
- Never prefix server secrets with `VITE_`.
- Generate a strong random encryption key using a cryptographically secure method and follow the code's required encoding/length.
- Confirm embedding model dimensions before applying the vector migration.
- Use separate credentials for development and production.
- Do not put GitHub access tokens in frontend environment variables.

## 7. Run locally

The exact scripts depend on the generated `package.json`. The intended commands are:

```powershell
pnpm dev
```

If the repository defines separate scripts, use the documented commands, for example:

```powershell
pnpm --filter web dev
pnpm --filter api dev
pnpm --filter worker dev
```

The web app is typically served by Vite on port `5173`; the API example uses port `4000`. Treat the actual terminal output and project configuration as authoritative.

Verify API health:

```powershell
Invoke-RestMethod http://localhost:4000/health
```

## 8. Git workflow

Before making changes:

```powershell
git status
git pull
```

After a completed and tested phase:

```powershell
git add .
git commit -m "feat: describe the completed change"
git push
```

Review staged files before committing:

```powershell
git diff --cached
```

Do not commit `.env`, OAuth credentials, service-role keys, private repository exports, or generated build artifacts.

## 9. Common setup problems

| Problem | Check |
|---|---|
| `node` is not recognized | Reinstall Node.js LTS and reopen PowerShell |
| `pnpm` is not recognized | Run `corepack enable`, then reopen terminal |
| Port already in use | Stop the process using the port or update the configured port |
| Supabase unauthorized | Check URL/key pairing, JWT, and RLS policies |
| GitHub OAuth redirect mismatch | Ensure callback URL exactly matches GitHub OAuth app configuration |
| Embedding dimension error | Confirm provider model dimensions match `vector(n)` migration |
| CORS error | Ensure `WEB_ORIGIN` matches the actual local frontend origin |
| Indexing stalls | Inspect worker logs and persisted job stage; check provider rate limits |
| Environment variable missing | Compare local `.env` against `.env.example` and restart the process |

## 10. Pre-deployment checklist

- [ ] Production Supabase project is separate from development.
- [ ] All migrations applied and RLS tested.
- [ ] GitHub OAuth production callback configured.
- [ ] Production environment variables configured in hosting dashboards.
- [ ] Service-role key and encryption key are server-only.
- [ ] CORS allowlist contains only approved origins.
- [ ] Frontend, API, and worker deploy independently and report health.
- [ ] Logs redact credentials and repository secrets.
- [ ] Rate limits, timeouts, and provider retry behavior configured.
- [ ] Repository deletion and GitHub disconnect tested.
- [ ] Privacy policy and terms are available before public launch.
- [ ] End-to-end smoke test completed using a non-sensitive test repository.
