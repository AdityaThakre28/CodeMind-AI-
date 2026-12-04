import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FolderGit2, GitBranch, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import type { GitHubConnectionStatus, GitHubRepositoryItem, Repository } from '@codemind/shared';
import { AppShell } from '../components/AppShell';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import {
  ApiClientError,
  deleteRepository,
  fetchGitHubConnection,
  fetchGitHubRepositories,
  fetchRepositories,
  getGitHubConnectUrl,
  importRepository,
} from '../lib/api';

export function WorkspacePage() {
  const { session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const accessToken = session?.access_token ?? '';

  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [ghStatus, setGhStatus] = useState<GitHubConnectionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [ghRepos, setGhRepos] = useState<GitHubRepositoryItem[]>([]);
  const [ghReposLoading, setGhReposLoading] = useState(false);
  const [ghReposError, setGhReposError] = useState<string | null>(null);
  const [repoSearch, setRepoSearch] = useState('');
  const [importingFullName, setImportingFullName] = useState<string | null>(null);
  const [deletingRepo, setDeletingRepo] = useState<Repository | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const [reposData, connectionData] = await Promise.all([
        fetchRepositories(accessToken),
        fetchGitHubConnection(accessToken).catch(() => null),
      ]);
      setRepositories(reposData);
      setGhStatus(connectionData);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to load workspace';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (searchParams.get('github') === 'connected') {
      const next = new URLSearchParams(searchParams);
      next.delete('github');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  async function handleConnectGitHub() {
    setError(null);
    try {
      const url = await getGitHubConnectUrl(accessToken);
      window.location.assign(url);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to start GitHub OAuth';
      setError(msg);
    }
  }

  async function openImportModal() {
    setImportModalOpen(true);
    setGhReposLoading(true);
    setGhReposError(null);
    try {
      const list = await fetchGitHubRepositories(accessToken);
      setGhRepos(list);
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : 'Failed to load GitHub repositories';
      setGhReposError(msg);
    } finally {
      setGhReposLoading(false);
    }
  }

  async function handleImport(item: GitHubRepositoryItem) {
    setImportingFullName(item.fullName);
    setGhReposError(null);
    try {
      const created = await importRepository(accessToken, {
        ownerLogin: item.ownerLogin,
        name: item.name,
      });
      setRepositories((prev) => [created, ...prev]);
      setGhRepos((prev) =>
        prev.map((r) =>
          r.providerRepoId === item.providerRepoId ? { ...r, alreadyImported: true } : r,
        ),
      );
      setImportModalOpen(false);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to import repository';
      setGhReposError(msg);
    } finally {
      setImportingFullName(null);
    }
  }

  async function confirmDelete() {
    if (!deletingRepo) return;
    setDeletingBusy(true);
    try {
      await deleteRepository(accessToken, deletingRepo.id);
      setRepositories((prev) => prev.filter((r) => r.id !== deletingRepo.id));
      setDeletingRepo(null);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to delete repository';
      setError(msg);
    } finally {
      setDeletingBusy(false);
    }
  }

  const filteredGhRepos = useMemo(() => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return ghRepos;
    return ghRepos.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        (r.description ?? '').toLowerCase().includes(q) ||
        (r.language ?? '').toLowerCase().includes(q),
    );
  }, [ghRepos, repoSearch]);

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Repositories</h1>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Import a repository, index its source files, and ask citation-backed questions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
            {ghStatus?.connected ? (
              <button
                type="button"
                onClick={() => void openImportModal()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Import repository</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleConnectGitHub()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90"
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>Connect GitHub</span>
              </button>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-[var(--danger)]/30 bg-[var(--danger)]/5 p-3 text-xs text-[var(--danger)]"
          >
            {error}
          </div>
        )}

        {ghStatus && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs">
            {ghStatus.connected ? (
              <span className="text-[var(--muted-foreground)]">
                GitHub connected as{' '}
                <strong className="font-medium text-[var(--foreground)]">
                  @{ghStatus.username}
                </strong>
              </span>
            ) : (
              <span className="text-[var(--muted-foreground)]">
                Connect your GitHub account with read-only permissions to list and import
                repositories.
              </span>
            )}
            <Link to="/settings" className="font-medium text-[var(--primary)] hover:underline">
              Manage connection
            </Link>
          </div>
        )}

        {loading ? (
          <div className="mt-6 space-y-3">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-24 animate-pulse rounded-lg border border-[var(--border)] bg-[var(--surface)]"
              />
            ))}
          </div>
        ) : repositories.length === 0 ? (
          <div className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <FolderGit2 className="mx-auto h-8 w-8 text-[var(--muted-foreground)]" />
            <h2 className="mt-3 text-sm font-semibold">No repositories imported</h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {ghStatus?.connected
                ? 'Select a GitHub repository to import into your workspace.'
                : 'Connect GitHub first to browse and import your repositories.'}
            </p>
            <div className="mt-5">
              {ghStatus?.connected ? (
                <button
                  type="button"
                  onClick={() => void openImportModal()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--primary)] px-4 py-2 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Import repository</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleConnectGitHub()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--primary)] px-4 py-2 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>Connect GitHub</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {repositories.map((repo) => (
              <div
                key={repo.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/repositories/${repo.id}`}
                      className="truncate text-sm font-semibold text-[var(--foreground)] hover:text-[var(--primary)] hover:underline"
                    >
                      {repo.fullName}
                    </Link>
                    <StatusBadge status={repo.indexingStatus} />
                    {repo.visibility && (
                      <span className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--muted-foreground)]">
                        {repo.visibility}
                      </span>
                    )}
                  </div>
                  {repo.description && (
                    <p className="mt-1 truncate text-xs text-[var(--muted-foreground)]">
                      {repo.description}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[var(--muted-foreground)]">
                    <span>Branch: {repo.defaultBranch ?? '—'}</span>
                    <span>
                      Commit:{' '}
                      <code>
                        {(repo.indexedCommitSha ?? repo.headCommitSha ?? '—').slice(0, 7)}
                      </code>
                    </span>
                    <span>Files: {repo.fileCount}</span>
                    <span>Chunks: {repo.chunkCount}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    to={`/repositories/${repo.id}`}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
                  >
                    Open
                  </Link>
                  <button
                    type="button"
                    aria-label={`Delete ${repo.fullName}`}
                    onClick={() => setDeletingRepo(repo)}
                    className="rounded-md border border-[var(--border)] p-1.5 text-[var(--muted-foreground)] hover:border-[var(--danger)]/40 hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {importModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
        >
          <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-lg">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
              <h2 id="import-dialog-title" className="text-sm font-semibold">
                Import GitHub repository
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setImportModalOpen(false)}
                className="rounded p-1 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-[var(--border)] px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
                <input
                  type="search"
                  value={repoSearch}
                  onChange={(e) => setRepoSearch(e.target.value)}
                  placeholder="Filter repositories by name, language, or description…"
                  className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] py-1.5 pr-3 pl-8 text-xs focus:border-[var(--primary)] focus:outline-none"
                />
              </div>
              <p className="mt-2 text-[11px] text-[var(--muted-foreground)]">
                CodeMind AI requests read-only access and indexes supported text files only.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {ghReposError && (
                <div className="mb-3 rounded-md border border-[var(--danger)]/30 bg-[var(--danger)]/5 p-3 text-xs text-[var(--danger)]">
                  {ghReposError}
                </div>
              )}

              {ghReposLoading ? (
                <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                  Loading accessible GitHub repositories…
                </div>
              ) : filteredGhRepos.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                  No matching repositories found.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredGhRepos.map((item) => (
                    <div
                      key={item.providerRepoId}
                      className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold">{item.fullName}</span>
                          <span className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] text-[var(--muted-foreground)]">
                            {item.visibility}
                          </span>
                          {item.language && (
                            <span className="text-[11px] text-[var(--muted-foreground)]">
                              {item.language}
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="mt-0.5 truncate text-xs text-[var(--muted-foreground)]">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={item.alreadyImported || importingFullName === item.fullName}
                        onClick={() => void handleImport(item)}
                        className="shrink-0 rounded-md bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:text-[var(--muted-foreground)]"
                      >
                        {item.alreadyImported
                          ? 'Imported'
                          : importingFullName === item.fullName
                            ? 'Importing…'
                            : 'Import'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {deletingRepo && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-repo-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 shadow-lg">
            <h2 id="delete-repo-title" className="text-sm font-semibold">
              Delete {deletingRepo.fullName}?
            </h2>
            <p className="mt-2 text-xs leading-5 text-[var(--muted-foreground)]">
              This permanently removes the imported repository, indexed files, code chunks, indexing
              jobs, and conversation history from CodeMind AI. Your GitHub repository is not
              modified.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingRepo(null)}
                className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void confirmDelete()}
                className="rounded-md bg-[var(--danger)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {deletingBusy ? 'Deleting…' : 'Delete repository'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
