import { useCallback, useEffect, useState } from 'react';
import { GitBranch, Unplug } from 'lucide-react';
import type { GitHubConnectionStatus } from '@codemind/shared';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import {
  ApiClientError,
  disconnectGitHub,
  fetchGitHubConnection,
  getGitHubConnectUrl,
} from '../lib/api';

export function SettingsPage() {
  const { profile, user, session } = useAuth();
  const accessToken = session?.access_token ?? '';

  const [ghStatus, setGhStatus] = useState<GitHubConnectionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConnection = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const status = await fetchGitHubConnection(accessToken);
      setGhStatus(status);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to load GitHub status';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadConnection();
  }, [loadConnection]);

  async function handleConnect() {
    setBusy(true);
    setError(null);
    try {
      const url = await getGitHubConnectUrl(accessToken);
      window.location.assign(url);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to start GitHub OAuth';
      setError(msg);
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    setError(null);
    try {
      await disconnectGitHub(accessToken);
      setGhStatus({ connected: false, username: null, scopes: [], connectedAt: null });
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to disconnect GitHub';
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-6 py-8">
        <div className="border-b border-[var(--border)] pb-4">
          <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Manage your account and GitHub integration.
          </p>
        </div>

        <section className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="text-sm font-semibold">Account</h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[var(--muted-foreground)]">Display name</dt>
              <dd className="mt-0.5 font-medium">{profile?.displayName ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted-foreground)]">Email</dt>
              <dd className="mt-0.5 font-medium">{user?.email ?? '—'}</dd>
            </div>
          </dl>
        </section>

        <section className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="text-sm font-semibold">GitHub integration</h2>
          <p className="mt-1 text-xs leading-5 text-[var(--muted-foreground)]">
            Tokens are encrypted and stored server-side. Disconnecting GitHub revokes future
            provider access without deleting your already-imported repositories.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-md border border-[var(--danger)]/30 bg-[var(--danger)]/5 p-3 text-xs text-[var(--danger)]"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="mt-4 text-xs text-[var(--muted-foreground)]">
              Checking GitHub connection…
            </div>
          ) : ghStatus?.connected ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-4">
              <div>
                <div className="text-xs font-semibold">Connected as @{ghStatus.username}</div>
                <div className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  Scopes: {ghStatus.scopes.length > 0 ? ghStatus.scopes.join(', ') : 'default'}
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDisconnect()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--danger)]/40 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger)]/5 disabled:opacity-50"
              >
                <Unplug className="h-3.5 w-3.5" />
                <span>{busy ? 'Disconnecting…' : 'Disconnect GitHub'}</span>
              </button>
            </div>
          ) : (
            <div className="mt-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConnect()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--primary)] px-4 py-2 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>{busy ? 'Redirecting…' : 'Connect GitHub'}</span>
              </button>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
