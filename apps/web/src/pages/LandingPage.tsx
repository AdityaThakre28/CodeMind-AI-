import { Link } from 'react-router-dom';
import { ArrowRight, FileCode2, GitBranch, MessageSquareCode, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LandingPage() {
  const { session } = useAuth();

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <FileCode2 className="h-4 w-4 text-[var(--primary)]" />
            <span>CodeMind AI</span>
          </Link>
          <div className="flex items-center gap-3">
            {session ? (
              <Link
                to="/workspace"
                className="rounded-md bg-[var(--primary)] px-3.5 py-1.5 text-sm font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90"
              >
                Open Workspace
              </Link>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                >
                  Sign in
                </Link>
                <Link
                  to="/auth?mode=signup"
                  className="rounded-md bg-[var(--primary)] px-3.5 py-1.5 text-sm font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16">
        <section className="max-w-3xl">
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--foreground)] sm:text-4xl">
            Understand unfamiliar codebases with answers grounded in your source files.
          </h1>
          <p className="mt-4 text-base leading-7 text-[var(--muted-foreground)]">
            Connect a GitHub repository, index its supported source files at a pinned commit, and
            ask engineering questions backed by verifiable file paths and line ranges.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              to={session ? '/workspace' : '/auth?mode=signup'}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--primary)] px-4 py-2.5 text-sm font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90"
            >
              <span>{session ? 'Go to Workspace' : 'Start with your repository'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <section className="mt-16 grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <GitBranch className="h-4 w-4 text-[var(--primary)]" />
              <span>1. Connect repository</span>
            </div>
            <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
              Authorize GitHub with read-only access. OAuth tokens are encrypted and stored
              server-side, never in browser storage.
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <FileCode2 className="h-4 w-4 text-[var(--primary)]" />
              <span>2. Index source code</span>
            </div>
            <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
              Supported text files are extracted, screened for secrets, split into line-numbered
              chunks, and embedded for semantic retrieval.
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MessageSquareCode className="h-4 w-4 text-[var(--primary)]" />
              <span>3. Ask with citations</span>
            </div>
            <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
              Every repository-specific answer cites retrieved file paths and line ranges, or
              explicitly states when evidence is insufficient.
            </p>
          </div>
        </section>

        <section className="mt-12 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]" />
            <div>
              <h2 className="text-sm font-semibold">Read-only by design</h2>
              <p className="mt-1 text-sm leading-6 text-[var(--muted-foreground)]">
                CodeMind AI never modifies repository code, executes untrusted build scripts, or
                embeds common secret files such as <code className="text-xs">.env</code> or private
                keys. You can disconnect GitHub or delete indexed repositories at any time.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
