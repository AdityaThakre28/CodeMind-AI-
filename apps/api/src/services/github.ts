import crypto from 'node:crypto';
import type { ApiEnv, GitHubConnectionStatus, GitHubRepositoryItem } from '@codemind/shared';
import {
  decryptSecret,
  encryptSecret,
  signStatePayload,
  verifyStatePayload,
} from '../lib/crypto.js';
import { AppError } from '../lib/errors.js';
import { createSupabaseAdminClient } from '../lib/supabase.js';

interface GitHubConnectionRow {
  id: string;
  user_id: string;
  provider_user_id: string;
  provider_username: string | null;
  encrypted_access_token: string;
  scopes: string[] | null;
  created_at: string;
}

interface GitHubApiRepo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  private: boolean;
  visibility?: string;
  language: string | null;
  default_branch: string;
  updated_at: string;
  owner: {
    login: string;
  };
}

interface GitHubOAuthState {
  userId: string;
  nonce: string;
  exp: number;
}

function requireGitHubOAuthConfig(env: ApiEnv): {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  stateSecret: string;
} {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    throw new AppError(
      503,
      'CONFIG_MISSING',
      'GitHub OAuth is not configured on the server (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET)',
    );
  }
  const stateSecret = env.TOKEN_ENCRYPTION_KEY ?? env.GITHUB_CLIENT_SECRET;
  return {
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    callbackUrl: env.GITHUB_CALLBACK_URL,
    stateSecret,
  };
}

export function buildGitHubAuthorizeUrl(env: ApiEnv, userId: string): string {
  const config = requireGitHubOAuthConfig(env);
  const state = signStatePayload(
    {
      userId,
      nonce: crypto.randomBytes(12).toString('hex'),
      exp: Math.floor(Date.now() / 1000) + 600,
    },
    config.stateSecret,
  );

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.callbackUrl,
    scope: 'read:user repo',
    state,
  });

  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

export function verifyGitHubOAuthState(env: ApiEnv, stateToken: string): string {
  const config = requireGitHubOAuthConfig(env);
  const payload = verifyStatePayload<GitHubOAuthState>(stateToken, config.stateSecret);
  if (!payload || !payload.userId || payload.exp < Math.floor(Date.now() / 1000)) {
    throw new AppError(400, 'INVALID_OAUTH_STATE', 'GitHub OAuth state is invalid or expired');
  }
  return payload.userId;
}

export async function handleGitHubCallback(
  env: ApiEnv,
  code: string,
  stateToken: string,
): Promise<void> {
  const userId = verifyGitHubOAuthState(env, stateToken);
  const config = requireGitHubOAuthConfig(env);

  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.callbackUrl,
    }),
  });

  if (!tokenRes.ok) {
    throw new AppError(502, 'PROVIDER_ERROR', 'Failed to exchange GitHub authorization code');
  }

  const tokenJson = (await tokenRes.json()) as {
    access_token?: string;
    scope?: string;
    error?: string;
    error_description?: string;
  };

  if (!tokenJson.access_token) {
    throw new AppError(
      400,
      'GITHUB_OAUTH_FAILED',
      tokenJson.error_description ?? tokenJson.error ?? 'GitHub did not return an access token',
    );
  }

  const userRes = await fetch('https://api.github.com/user', {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${tokenJson.access_token}`,
      'User-Agent': 'CodeMind-AI',
    },
  });

  if (!userRes.ok) {
    throw new AppError(502, 'PROVIDER_ERROR', 'Failed to verify GitHub user profile');
  }

  const ghUser = (await userRes.json()) as { id: number; login: string };
  const encryptedToken = encryptSecret(tokenJson.access_token, env.TOKEN_ENCRYPTION_KEY);
  const scopes = tokenJson.scope
    ? tokenJson.scope
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const admin = createSupabaseAdminClient(env);
  const { error } = await admin.from('github_connections').upsert(
    {
      user_id: userId,
      provider: 'github',
      provider_user_id: String(ghUser.id),
      provider_username: ghUser.login,
      encrypted_access_token: encryptedToken,
      token_key_version: 'v1',
      scopes,
    },
    { onConflict: 'user_id,provider,provider_user_id' },
  );

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to persist GitHub connection');
  }
}

export async function getGitHubConnectionStatus(
  env: ApiEnv,
  userId: string,
): Promise<GitHubConnectionStatus> {
  const admin = createSupabaseAdminClient(env);
  const { data, error } = await admin
    .from('github_connections')
    .select('provider_username, scopes, created_at')
    .eq('user_id', userId)
    .eq('provider', 'github')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<Pick<GitHubConnectionRow, 'provider_username' | 'scopes' | 'created_at'>>();

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to read GitHub connection status');
  }

  if (!data) {
    return {
      connected: false,
      username: null,
      scopes: [],
      connectedAt: null,
    };
  }

  return {
    connected: true,
    username: data.provider_username,
    scopes: data.scopes ?? [],
    connectedAt: data.created_at,
  };
}

export async function getDecryptedGitHubToken(env: ApiEnv, userId: string): Promise<string> {
  const admin = createSupabaseAdminClient(env);
  const { data, error } = await admin
    .from('github_connections')
    .select('encrypted_access_token')
    .eq('user_id', userId)
    .eq('provider', 'github')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<Pick<GitHubConnectionRow, 'encrypted_access_token'>>();

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to look up GitHub connection');
  }

  if (!data) {
    throw new AppError(400, 'GITHUB_NOT_CONNECTED', 'Connect your GitHub account first');
  }

  return decryptSecret(data.encrypted_access_token, env.TOKEN_ENCRYPTION_KEY);
}

export async function disconnectGitHub(env: ApiEnv, userId: string): Promise<void> {
  const admin = createSupabaseAdminClient(env);
  const { error } = await admin
    .from('github_connections')
    .delete()
    .eq('user_id', userId)
    .eq('provider', 'github');

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to disconnect GitHub');
  }
}

export async function githubFetch<T>(token: string, url: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'CodeMind-AI',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });

  if (res.status === 401) {
    throw new AppError(
      401,
      'GITHUB_TOKEN_REVOKED',
      'GitHub authorization expired or was revoked. Reconnect GitHub in Settings.',
    );
  }

  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (remaining === '0' || res.status === 429) {
      throw new AppError(
        429,
        'GITHUB_RATE_LIMITED',
        'GitHub API rate limit reached. Please retry shortly.',
      );
    }
    throw new AppError(403, 'GITHUB_FORBIDDEN', 'GitHub denied access to the requested resource');
  }

  if (res.status === 404) {
    throw new AppError(404, 'GITHUB_NOT_FOUND', 'Requested GitHub repository or branch not found');
  }

  if (!res.ok) {
    throw new AppError(502, 'PROVIDER_ERROR', `GitHub API returned status ${res.status}`);
  }

  return (await res.json()) as T;
}

export async function listAccessibleGitHubRepositories(
  env: ApiEnv,
  userId: string,
  importedRepoIds: Set<string>,
): Promise<GitHubRepositoryItem[]> {
  const token = await getDecryptedGitHubToken(env, userId);
  const repos = await githubFetch<GitHubApiRepo[]>(
    token,
    'https://api.github.com/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator,organization_member',
  );

  return repos.map((repo) => ({
    providerRepoId: String(repo.id),
    ownerLogin: repo.owner.login,
    name: repo.name,
    fullName: repo.full_name,
    description: repo.description,
    htmlUrl: repo.html_url,
    visibility: repo.visibility ?? (repo.private ? 'private' : 'public'),
    language: repo.language,
    defaultBranch: repo.default_branch,
    updatedAt: repo.updated_at,
    alreadyImported: importedRepoIds.has(String(repo.id)),
  }));
}

export async function fetchGitHubRepoSnapshotMeta(
  token: string,
  ownerLogin: string,
  name: string,
): Promise<{
  providerRepoId: string;
  ownerLogin: string;
  name: string;
  fullName: string;
  description: string | null;
  htmlUrl: string;
  visibility: string;
  defaultBranch: string;
  headCommitSha: string;
}> {
  const repo = await githubFetch<GitHubApiRepo>(
    token,
    `https://api.github.com/repos/${encodeURIComponent(ownerLogin)}/${encodeURIComponent(name)}`,
  );

  const branchData = await githubFetch<{ commit: { sha: string } }>(
    token,
    `https://api.github.com/repos/${encodeURIComponent(repo.owner.login)}/${encodeURIComponent(repo.name)}/branches/${encodeURIComponent(repo.default_branch)}`,
  );

  return {
    providerRepoId: String(repo.id),
    ownerLogin: repo.owner.login,
    name: repo.name,
    fullName: repo.full_name,
    description: repo.description,
    htmlUrl: repo.html_url,
    visibility: repo.visibility ?? (repo.private ? 'private' : 'public'),
    defaultBranch: repo.default_branch,
    headCommitSha: branchData.commit.sha,
  };
}
