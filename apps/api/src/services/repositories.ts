import type { ApiEnv, ImportRepositoryRequest, Repository } from '@codemind/shared';
import { AppError } from '../lib/errors.js';
import { createSupabaseUserClient } from '../lib/supabase.js';
import { fetchGitHubRepoSnapshotMeta, getDecryptedGitHubToken } from './github.js';

export interface RepositoryRow {
  id: string;
  user_id: string;
  provider: string;
  provider_repo_id: string;
  owner_login: string;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string | null;
  visibility: string | null;
  default_branch: string | null;
  head_commit_sha: string | null;
  indexed_commit_sha: string | null;
  indexing_status: Repository['indexingStatus'];
  last_indexed_at: string | null;
  file_count: number;
  chunk_count: number;
  created_at: string;
  updated_at: string;
}

export function mapRepositoryRow(row: RepositoryRow): Repository {
  return {
    id: row.id,
    userId: row.user_id,
    provider: row.provider,
    providerRepoId: row.provider_repo_id,
    ownerLogin: row.owner_login,
    name: row.name,
    fullName: row.full_name,
    description: row.description,
    htmlUrl: row.html_url,
    visibility: row.visibility,
    defaultBranch: row.default_branch,
    headCommitSha: row.head_commit_sha,
    indexedCommitSha: row.indexed_commit_sha,
    indexingStatus: row.indexing_status,
    lastIndexedAt: row.last_indexed_at,
    fileCount: row.file_count,
    chunkCount: row.chunk_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listUserRepositories(
  env: ApiEnv,
  userId: string,
  accessToken: string,
): Promise<Repository[]> {
  const supabase = createSupabaseUserClient(env, accessToken);
  const { data, error } = await supabase
    .from('repositories')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .returns<RepositoryRow[]>();

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to list repositories');
  }

  return (data ?? []).map(mapRepositoryRow);
}

export async function getUserRepository(
  env: ApiEnv,
  userId: string,
  accessToken: string,
  repositoryId: string,
): Promise<Repository> {
  const supabase = createSupabaseUserClient(env, accessToken);
  const { data, error } = await supabase
    .from('repositories')
    .select('*')
    .eq('id', repositoryId)
    .eq('user_id', userId)
    .maybeSingle<RepositoryRow>();

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to load repository');
  }

  if (!data) {
    throw new AppError(404, 'NOT_FOUND', 'Repository not found');
  }

  return mapRepositoryRow(data);
}

export async function importUserRepository(
  env: ApiEnv,
  userId: string,
  accessToken: string,
  input: ImportRepositoryRequest,
): Promise<Repository> {
  const token = await getDecryptedGitHubToken(env, userId);
  const meta = await fetchGitHubRepoSnapshotMeta(token, input.ownerLogin, input.name);

  const supabase = createSupabaseUserClient(env, accessToken);
  const { data: existing } = await supabase
    .from('repositories')
    .select('id')
    .eq('user_id', userId)
    .eq('provider', 'github')
    .eq('provider_repo_id', meta.providerRepoId)
    .maybeSingle<{ id: string }>();

  if (existing) {
    throw new AppError(409, 'REPOSITORY_ALREADY_IMPORTED', 'This repository is already imported');
  }

  const { data, error } = await supabase
    .from('repositories')
    .insert({
      user_id: userId,
      provider: 'github',
      provider_repo_id: meta.providerRepoId,
      owner_login: meta.ownerLogin,
      name: meta.name,
      full_name: meta.fullName,
      description: meta.description,
      html_url: meta.htmlUrl,
      visibility: meta.visibility,
      default_branch: meta.defaultBranch,
      head_commit_sha: meta.headCommitSha,
      indexing_status: 'not_indexed',
    })
    .select('*')
    .single<RepositoryRow>();

  if (error || !data) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to import repository');
  }

  return mapRepositoryRow(data);
}

export async function deleteUserRepository(
  env: ApiEnv,
  userId: string,
  accessToken: string,
  repositoryId: string,
): Promise<void> {
  const supabase = createSupabaseUserClient(env, accessToken);
  const { data, error } = await supabase
    .from('repositories')
    .delete()
    .eq('id', repositoryId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle<{ id: string }>();

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to delete repository');
  }

  if (!data) {
    throw new AppError(404, 'NOT_FOUND', 'Repository not found');
  }
}
