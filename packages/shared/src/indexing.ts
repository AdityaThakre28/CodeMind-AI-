import { z } from 'zod';
import { RepositorySchema } from './repositories.js';

export const IndexingJobStatusSchema = z.enum([
  'queued',
  'running',
  'succeeded',
  'partial',
  'failed',
  'cancelled',
]);

export type IndexingJobStatus = z.infer<typeof IndexingJobStatusSchema>;

export const IndexingJobSchema = z.object({
  id: z.string().uuid(),
  repositoryId: z.string().uuid(),
  requestedBy: z.string().uuid(),
  targetCommitSha: z.string(),
  status: IndexingJobStatusSchema,
  stage: z.string().nullable(),
  attemptCount: z.number().int(),
  filesDiscovered: z.number().int(),
  filesProcessed: z.number().int(),
  chunksCreated: z.number().int(),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  createdAt: z.string(),
});

export type IndexingJob = z.infer<typeof IndexingJobSchema>;

export const TriggerIndexResponseSchema = z.object({
  job: IndexingJobSchema,
});

export type TriggerIndexResponse = z.infer<typeof TriggerIndexResponseSchema>;

export const RepositoryStatusResponseSchema = z.object({
  repository: RepositorySchema,
  latestJob: IndexingJobSchema.nullable(),
});

export type RepositoryStatusResponse = z.infer<typeof RepositoryStatusResponseSchema>;

export const RepositoryFileSummarySchema = z.object({
  id: z.string().uuid(),
  repositoryId: z.string().uuid(),
  path: z.string(),
  language: z.string().nullable(),
  extension: z.string().nullable(),
  sizeBytes: z.number().int(),
  status: z.enum(['indexed', 'skipped', 'failed']),
  skipReason: z.string().nullable(),
});

export type RepositoryFileSummary = z.infer<typeof RepositoryFileSummarySchema>;

export const RepositoryFilesResponseSchema = z.object({
  files: z.array(RepositoryFileSummarySchema),
});

export type RepositoryFilesResponse = z.infer<typeof RepositoryFilesResponseSchema>;

export const RepositoryFileDetailSchema = RepositoryFileSummarySchema.extend({
  contentText: z.string().nullable(),
});

export type RepositoryFileDetail = z.infer<typeof RepositoryFileDetailSchema>;

export const RepositoryFileDetailResponseSchema = z.object({
  file: RepositoryFileDetailSchema,
});

export type RepositoryFileDetailResponse = z.infer<typeof RepositoryFileDetailResponseSchema>;

export interface EmbeddingProvider {
  readonly model: string;
  readonly dimensions: number;
  embedTexts(texts: string[]): Promise<number[][]>;
}
