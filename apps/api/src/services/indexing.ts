import type {
  ApiEnv,
  IndexingJob,
  RepositoryFileDetail,
  RepositoryFileSummary,
  RepositoryStatusResponse,
} from '@codemind/shared';
import { AppError } from '../lib/errors.js';
import { createSupabaseAdminClient, createSupabaseUserClient } from '../lib/supabase.js';
import { fetchGitHubRepoSnapshotMeta, getDecryptedGitHubToken } from './github.js';
import { getUserRepository } from './repositories.js';

interface IndexingJobRow {
  id: string;
  repository_id: string;
  requested_by: string;
  target_commit_sha: string;
  status: IndexingJob['status'];
  stage: string | null;
  attempt_count: number;
  files_discovered: number;
  files_processed: number;
  chunks_created: number;
  error_code: string | null;
  error_message: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

interface RepositoryFileRow {
  id: string;
  repository_id: string;
  path: string;
  language: string | null;
  extension: string | null;
  size_bytes: number;
  status: RepositoryFileSummary['status'];
  skip_reason: string | null;
  content_text?: string | null;
}

function mapJobRow(row: IndexingJobRow): IndexingJob {
  return {
    id: row.id,
    repositoryId: row.repository_id,
    requestedBy: row.requested_by,
    targetCommitSha: row.target_commit_sha,
    status: row.status,
    stage: row.stage,
    attemptCount: row.attempt_count,
    filesDiscovered: row.files_discovered,
    filesProcessed: row.files_processed,
    chunksCreated: row.chunks_created,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    createdAt: row.created_at,
  };
}

export async function queueRepositoryIndexing(
  env: ApiEnv,
  userId: string,
  accessToken: string,
  repositoryId: string,
): Promise<IndexingJob> {
  const repo = await getUserRepository(env, userId, accessToken, repositoryId);
  const admin = createSupabaseAdminClient(env);

  const { data: activeJob } = await admin
    .from('indexing_jobs')
    .select('*')
    .eq('repository_id', repo.id)
    .in('status', ['queued', 'running'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<IndexingJobRow>();

  if (activeJob) {
    return mapJobRow(activeJob);
  }

  let targetSha = repo.headCommitSha;
  try {
    const token = await getDecryptedGitHubToken(env, userId);
    const meta = await fetchGitHubRepoSnapshotMeta(token, repo.ownerLogin, repo.name);
    targetSha = meta.headCommitSha;
  } catch (err) {
    if (!targetSha) {
      throw err;
    }
  }

  if (!targetSha) {
    throw new AppError(400, 'MISSING_COMMIT_SHA', 'Unable to determine repository head commit SHA');
  }

  const { data: job, error: insertErr } = await admin
    .from('indexing_jobs')
    .insert({
      repository_id: repo.id,
      requested_by: userId,
      target_commit_sha: targetSha,
      status: 'queued',
      stage: 'queued',
    })
    .select('*')
    .single<IndexingJobRow>();

  if (insertErr || !job) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to enqueue indexing job');
  }

  await admin
    .from('repositories')
    .update({
      head_commit_sha: targetSha,
      indexing_status: 'queued',
    })
    .eq('id', repo.id);

  return mapJobRow(job);
}

export async function getRepositoryIndexingStatus(
  env: ApiEnv,
  userId: string,
  accessToken: string,
  repositoryId: string,
): Promise<RepositoryStatusResponse> {
  const repository = await getUserRepository(env, userId, accessToken, repositoryId);
  const supabase = createSupabaseUserClient(env, accessToken);

  const { data: latestJob, error } = await supabase
    .from('indexing_jobs')
    .select('*')
    .eq('repository_id', repository.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<IndexingJobRow>();

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to read indexing job status');
  }

  return {
    repository,
    latestJob: latestJob ? mapJobRow(latestJob) : null,
  };
}

export async function listRepositoryFiles(
  env: ApiEnv,
  userId: string,
  accessToken: string,
  repositoryId: string,
): Promise<RepositoryFileSummary[]> {
  await getUserRepository(env, userId, accessToken, repositoryId);
  const supabase = createSupabaseUserClient(env, accessToken);

  const { data, error } = await supabase
    .from('repository_files')
    .select('id, repository_id, path, language, extension, size_bytes, status, skip_reason')
    .eq('repository_id', repositoryId)
    .order('path', { ascending: true })
    .returns<RepositoryFileRow[]>();

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to list repository files');
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    repositoryId: row.repository_id,
    path: row.path,
    language: row.language,
    extension: row.extension,
    sizeBytes: Number(row.size_bytes),
    status: row.status,
    skipReason: row.skip_reason,
  }));
}

export async function getRepositoryFileDetail(
  env: ApiEnv,
  userId: string,
  accessToken: string,
  repositoryId: string,
  fileId: string,
): Promise<RepositoryFileDetail> {
  await getUserRepository(env, userId, accessToken, repositoryId);
  const supabase = createSupabaseUserClient(env, accessToken);

  const { data, error } = await supabase
    .from('repository_files')
    .select(
      'id, repository_id, path, language, extension, size_bytes, status, skip_reason, content_text',
    )
    .eq('repository_id', repositoryId)
    .eq('id', fileId)
    .maybeSingle<RepositoryFileRow>();

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to load repository file');
  }

  if (!data) {
    throw new AppError(404, 'NOT_FOUND', 'File not found');
  }

  return {
    id: data.id,
    repositoryId: data.repository_id,
    path: data.path,
    language: data.language,
    extension: data.extension,
    sizeBytes: Number(data.size_bytes),
    status: data.status,
    skipReason: data.skip_reason,
    contentText: data.content_text ?? null,
  };
}
