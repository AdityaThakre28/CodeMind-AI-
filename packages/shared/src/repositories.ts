import { z } from 'zod';

export const IndexingStatusSchema = z.enum([
  'not_indexed',
  'queued',
  'indexing',
  'ready',
  'partial',
  'failed',
]);

export type IndexingStatus = z.infer<typeof IndexingStatusSchema>;

export const GitHubConnectionStatusSchema = z.object({
  connected: z.boolean(),
  username: z.string().nullable(),
  scopes: z.array(z.string()),
  connectedAt: z.string().nullable(),
});

export type GitHubConnectionStatus = z.infer<typeof GitHubConnectionStatusSchema>;

export const GitHubConnectResponseSchema = z.object({
  authorizeUrl: z.string().url(),
});

export type GitHubConnectResponse = z.infer<typeof GitHubConnectResponseSchema>;

export const GitHubRepositoryItemSchema = z.object({
  providerRepoId: z.string(),
  ownerLogin: z.string(),
  name: z.string(),
  fullName: z.string(),
  description: z.string().nullable(),
  htmlUrl: z.string().url(),
  visibility: z.string(),
  language: z.string().nullable(),
  defaultBranch: z.string(),
  updatedAt: z.string(),
  alreadyImported: z.boolean(),
});

export type GitHubRepositoryItem = z.infer<typeof GitHubRepositoryItemSchema>;

export const GitHubRepositoriesResponseSchema = z.object({
  repositories: z.array(GitHubRepositoryItemSchema),
});

export type GitHubRepositoriesResponse = z.infer<typeof GitHubRepositoriesResponseSchema>;

export const RepositorySchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  provider: z.string(),
  providerRepoId: z.string(),
  ownerLogin: z.string(),
  name: z.string(),
  fullName: z.string(),
  description: z.string().nullable(),
  htmlUrl: z.string().nullable(),
  visibility: z.string().nullable(),
  defaultBranch: z.string().nullable(),
  headCommitSha: z.string().nullable(),
  indexedCommitSha: z.string().nullable(),
  indexingStatus: IndexingStatusSchema,
  lastIndexedAt: z.string().nullable(),
  fileCount: z.number().int(),
  chunkCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Repository = z.infer<typeof RepositorySchema>;

export const ImportRepositoryRequestSchema = z.object({
  ownerLogin: z.string().min(1),
  name: z.string().min(1),
});

export type ImportRepositoryRequest = z.infer<typeof ImportRepositoryRequestSchema>;

export const RepositoriesListResponseSchema = z.object({
  repositories: z.array(RepositorySchema),
});

export type RepositoriesListResponse = z.infer<typeof RepositoriesListResponseSchema>;

export const RepositoryResponseSchema = z.object({
  repository: RepositorySchema,
});

export type RepositoryResponse = z.infer<typeof RepositoryResponseSchema>;
