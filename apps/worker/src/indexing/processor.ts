import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EmbeddingProvider, WorkerEnv } from '@codemind/shared';
import { chunkTextWithLines, normalizeLineEndings } from './chunker.js';
import { decryptSecret } from '../lib/crypto.js';
import {
  classifyRepositoryPath,
  containsSecretPattern,
  INDEXING_LIMITS,
  isLikelyBinary,
} from '../policy/file-policy.js';
import { OpenAIEmbeddingAdapter } from '../providers/openai-embedding.js';

interface IndexingJobRow {
  id: string;
  repository_id: string;
  requested_by: string;
  target_commit_sha: string;
  attempt_count: number;
}

interface RepositoryRow {
  id: string;
  user_id: string;
  owner_login: string;
  name: string;
  indexed_commit_sha: string | null;
}

interface GitHubTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree' | string;
  sha: string;
  size?: number;
}

async function githubApiGet<T>(token: string, url: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'CodeMind-AI-Worker',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!res.ok) {
    throw new Error(`GitHub API error (${res.status}) for ${url}`);
  }
  return (await res.json()) as T;
}

export async function processNextIndexingJob(
  supabase: SupabaseClient,
  env: WorkerEnv,
): Promise<boolean> {
  const { data: job, error: jobErr } = await supabase
    .from('indexing_jobs')
    .select('id, repository_id, requested_by, target_commit_sha, attempt_count')
    .eq('status', 'queued')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle<IndexingJobRow>();

  if (jobErr) {
    throw new Error(`Failed to query indexing_jobs: ${jobErr.message}`);
  }

  if (!job) {
    return false;
  }

  const { data: claimed } = await supabase
    .from('indexing_jobs')
    .update({
      status: 'running',
      stage: 'fetching_metadata',
      attempt_count: job.attempt_count + 1,
      started_at: new Date().toISOString(),
    })
    .eq('id', job.id)
    .eq('status', 'queued')
    .select('id')
    .maybeSingle<{ id: string }>();

  if (!claimed) {
    return false;
  }

  await supabase
    .from('repositories')
    .update({ indexing_status: 'indexing' })
    .eq('id', job.repository_id);

  try {
    if (!env.EMBEDDING_API_KEY) {
      throw new Error('EMBEDDING_API_KEY is not configured');
    }
    const embeddingProvider: EmbeddingProvider = new OpenAIEmbeddingAdapter(
      env.EMBEDDING_API_KEY,
      env.EMBEDDING_MODEL,
    );

    const { data: repo, error: repoErr } = await supabase
      .from('repositories')
      .select('id, user_id, owner_login, name, indexed_commit_sha')
      .eq('id', job.repository_id)
      .single<RepositoryRow>();

    if (repoErr || !repo) {
      throw new Error('Repository record not found');
    }

    const { data: ghConn } = await supabase
      .from('github_connections')
      .select('encrypted_access_token')
      .eq('user_id', repo.user_id)
      .eq('provider', 'github')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle<{ encrypted_access_token: string }>();

    if (!ghConn) {
      throw new Error('GitHub connection not found for repository owner');
    }

    const ghToken = decryptSecret(ghConn.encrypted_access_token, env.TOKEN_ENCRYPTION_KEY);

    const treeData = await githubApiGet<{ tree: GitHubTreeItem[]; truncated: boolean }>(
      ghToken,
      `https://api.github.com/repos/${encodeURIComponent(repo.owner_login)}/${encodeURIComponent(repo.name)}/git/trees/${encodeURIComponent(job.target_commit_sha)}?recursive=1`,
    );

    const blobs = treeData.tree.filter((item) => item.type === 'blob');
    const discoveredCount = blobs.length;

    await supabase
      .from('indexing_jobs')
      .update({
        stage: 'processing_files',
        files_discovered: discoveredCount,
      })
      .eq('id', job.id);

    let filesProcessed = 0;
    let totalChunksCreated = 0;
    let totalBytesProcessed = 0;
    let hadFailures = false;

    for (const item of blobs.slice(0, INDEXING_LIMITS.maxFilesPerRepo)) {
      const sizeBytes = item.size ?? 0;
      const decision = classifyRepositoryPath(item.path, sizeBytes);

      if (!decision.allowed) {
        await supabase.from('repository_files').upsert(
          {
            repository_id: repo.id,
            path: item.path,
            blob_sha: item.sha,
            language: decision.language,
            extension: decision.extension,
            size_bytes: sizeBytes,
            content_text: null,
            status: 'skipped',
            skip_reason: decision.reason ?? 'policy_excluded',
          },
          { onConflict: 'repository_id,path' },
        );
        filesProcessed++;
        continue;
      }

      if (totalBytesProcessed + sizeBytes > INDEXING_LIMITS.maxTotalBytesPerRepo) {
        await supabase.from('repository_files').upsert(
          {
            repository_id: repo.id,
            path: item.path,
            blob_sha: item.sha,
            language: decision.language,
            extension: decision.extension,
            size_bytes: sizeBytes,
            content_text: null,
            status: 'skipped',
            skip_reason: 'exceeds_repo_byte_budget',
          },
          { onConflict: 'repository_id,path' },
        );
        hadFailures = true;
        filesProcessed++;
        continue;
      }

      try {
        const blobData = await githubApiGet<{ content: string; encoding: string }>(
          ghToken,
          `https://api.github.com/repos/${encodeURIComponent(repo.owner_login)}/${encodeURIComponent(repo.name)}/git/blobs/${encodeURIComponent(item.sha)}`,
        );

        const rawBuf = Buffer.from(blobData.content ?? '', 'base64');
        if (isLikelyBinary(rawBuf)) {
          await supabase.from('repository_files').upsert(
            {
              repository_id: repo.id,
              path: item.path,
              blob_sha: item.sha,
              language: decision.language,
              extension: decision.extension,
              size_bytes: rawBuf.length,
              content_text: null,
              status: 'skipped',
              skip_reason: 'binary_content',
            },
            { onConflict: 'repository_id,path' },
          );
          filesProcessed++;
          continue;
        }

        const textContent = normalizeLineEndings(rawBuf.toString('utf8'));
        if (containsSecretPattern(textContent)) {
          await supabase.from('repository_files').upsert(
            {
              repository_id: repo.id,
              path: item.path,
              blob_sha: item.sha,
              language: decision.language,
              extension: decision.extension,
              size_bytes: rawBuf.length,
              content_text: null,
              status: 'skipped',
              skip_reason: 'secret_pattern_detected',
            },
            { onConflict: 'repository_id,path' },
          );
          hadFailures = true;
          filesProcessed++;
          continue;
        }

        const contentHash = crypto.createHash('sha256').update(textContent).digest('hex');
        const { data: fileRow, error: fileUpsertErr } = await supabase
          .from('repository_files')
          .upsert(
            {
              repository_id: repo.id,
              path: item.path,
              blob_sha: item.sha,
              language: decision.language,
              extension: decision.extension,
              size_bytes: rawBuf.length,
              content_text: textContent,
              content_hash: contentHash,
              status: 'indexed',
              skip_reason: null,
            },
            { onConflict: 'repository_id,path' },
          )
          .select('id')
          .single<{ id: string }>();

        if (fileUpsertErr || !fileRow) {
          throw new Error(`Failed to upsert repository_files for ${item.path}`);
        }

        // Idempotent chunk replacement for this file
        await supabase.from('code_chunks').delete().eq('file_id', fileRow.id);

        const chunks = chunkTextWithLines(textContent);
        if (chunks.length > 0) {
          const embeddings = await embeddingProvider.embedTexts(chunks.map((c) => c.content));
          const chunkRecords = chunks.map((chunk, idx) => ({
            repository_id: repo.id,
            file_id: fileRow.id,
            chunk_index: chunk.chunkIndex,
            content: chunk.content,
            start_line: chunk.startLine,
            end_line: chunk.endLine,
            token_count: chunk.tokenCount,
            embedding: JSON.stringify(embeddings[idx] ?? []),
            embedding_model: embeddingProvider.model,
            content_hash: chunk.contentHash,
          }));

          const { error: chunkErr } = await supabase.from('code_chunks').insert(chunkRecords);
          if (chunkErr) {
            throw new Error(`Failed to insert code_chunks for ${item.path}: ${chunkErr.message}`);
          }
          totalChunksCreated += chunkRecords.length;
        }

        totalBytesProcessed += rawBuf.length;
        filesProcessed++;
      } catch (fileErr) {
        hadFailures = true;
        filesProcessed++;
        const msg = fileErr instanceof Error ? fileErr.message : 'File processing error';
        await supabase.from('repository_files').upsert(
          {
            repository_id: repo.id,
            path: item.path,
            blob_sha: item.sha,
            language: decision.language,
            extension: decision.extension,
            size_bytes: sizeBytes,
            content_text: null,
            status: 'failed',
            skip_reason: msg.slice(0, 200),
          },
          { onConflict: 'repository_id,path' },
        );
      }

      if (filesProcessed % 10 === 0) {
        await supabase
          .from('indexing_jobs')
          .update({
            files_processed: filesProcessed,
            chunks_created: totalChunksCreated,
          })
          .eq('id', job.id);
      }
    }

    const finalRepoStatus = hadFailures || treeData.truncated ? 'partial' : 'ready';
    const finalJobStatus = hadFailures || treeData.truncated ? 'partial' : 'succeeded';

    const { count: indexedFileCount } = await supabase
      .from('repository_files')
      .select('id', { count: 'exact', head: true })
      .eq('repository_id', repo.id)
      .eq('status', 'indexed');

    const { count: totalChunkCount } = await supabase
      .from('code_chunks')
      .select('id', { count: 'exact', head: true })
      .eq('repository_id', repo.id);

    await supabase
      .from('repositories')
      .update({
        indexed_commit_sha: job.target_commit_sha,
        indexing_status: finalRepoStatus,
        last_indexed_at: new Date().toISOString(),
        file_count: indexedFileCount ?? 0,
        chunk_count: totalChunkCount ?? totalChunksCreated,
      })
      .eq('id', repo.id);

    await supabase
      .from('indexing_jobs')
      .update({
        status: finalJobStatus,
        stage: 'completed',
        files_processed: filesProcessed,
        chunks_created: totalChunksCreated,
        finished_at: new Date().toISOString(),
      })
      .eq('id', job.id);

    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Indexing job failed';
    await supabase
      .from('indexing_jobs')
      .update({
        status: 'failed',
        stage: 'failed',
        error_code: 'INDEXING_FAILED',
        error_message: message.slice(0, 500),
        finished_at: new Date().toISOString(),
      })
      .eq('id', job.id);

    await supabase
      .from('repositories')
      .update({ indexing_status: 'failed' })
      .eq('id', job.repository_id);

    return true;
  }
}
