import {
  ApiErrorSchema,
  ChatResponseSchema,
  ConversationMessagesResponseSchema,
  ConversationsListResponseSchema,
  GitHubConnectResponseSchema,
  GitHubConnectionStatusSchema,
  GitHubRepositoriesResponseSchema,
  MeResponseSchema,
  RepositoriesListResponseSchema,
  RepositoryFileDetailResponseSchema,
  RepositoryFilesResponseSchema,
  RepositoryResponseSchema,
  RepositoryStatusResponseSchema,
  TriggerIndexResponseSchema,
  type ChatRequest,
  type ChatResponse,
  type Conversation,
  type ConversationMessagesResponse,
  type GitHubConnectionStatus,
  type GitHubRepositoryItem,
  type ImportRepositoryRequest,
  type IndexingJob,
  type MeResponse,
  type Repository,
  type RepositoryFileDetail,
  type RepositoryFileSummary,
  type RepositoryStatusResponse,
} from '@codemind/shared';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'DELETE';
    accessToken?: string;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    const parsedErr = ApiErrorSchema.safeParse(json);
    if (parsedErr.success) {
      throw new ApiClientError(
        response.status,
        parsedErr.data.error.code,
        parsedErr.data.error.message,
      );
    }
    throw new ApiClientError(
      response.status,
      'REQUEST_FAILED',
      `Request failed with status ${response.status}`,
    );
  }

  return json as T;
}

export async function fetchMe(accessToken: string): Promise<MeResponse> {
  const data = await apiRequest<unknown>('/api/v1/me', { accessToken });
  return MeResponseSchema.parse(data);
}

export async function fetchGitHubConnection(accessToken: string): Promise<GitHubConnectionStatus> {
  const data = await apiRequest<unknown>('/api/v1/github/connection', { accessToken });
  return GitHubConnectionStatusSchema.parse(data);
}

export async function getGitHubConnectUrl(accessToken: string): Promise<string> {
  const data = await apiRequest<unknown>('/api/v1/github/connect', { accessToken });
  return GitHubConnectResponseSchema.parse(data).authorizeUrl;
}

export async function disconnectGitHub(accessToken: string): Promise<void> {
  await apiRequest<void>('/api/v1/github/connection', {
    method: 'DELETE',
    accessToken,
  });
}

export async function fetchGitHubRepositories(
  accessToken: string,
): Promise<GitHubRepositoryItem[]> {
  const data = await apiRequest<unknown>('/api/v1/github/repositories', { accessToken });
  return GitHubRepositoriesResponseSchema.parse(data).repositories;
}

export async function fetchRepositories(accessToken: string): Promise<Repository[]> {
  const data = await apiRequest<unknown>('/api/v1/repositories', { accessToken });
  return RepositoriesListResponseSchema.parse(data).repositories;
}

export async function importRepository(
  accessToken: string,
  payload: ImportRepositoryRequest,
): Promise<Repository> {
  const data = await apiRequest<unknown>('/api/v1/repositories', {
    method: 'POST',
    accessToken,
    body: payload,
  });
  return RepositoryResponseSchema.parse(data).repository;
}

export async function fetchRepository(
  accessToken: string,
  repositoryId: string,
): Promise<Repository> {
  const data = await apiRequest<unknown>(`/api/v1/repositories/${repositoryId}`, { accessToken });
  return RepositoryResponseSchema.parse(data).repository;
}

export async function deleteRepository(accessToken: string, repositoryId: string): Promise<void> {
  await apiRequest<void>(`/api/v1/repositories/${repositoryId}`, {
    method: 'DELETE',
    accessToken,
  });
}

export async function triggerIndexing(
  accessToken: string,
  repositoryId: string,
): Promise<IndexingJob> {
  const data = await apiRequest<unknown>(`/api/v1/repositories/${repositoryId}/index`, {
    method: 'POST',
    accessToken,
  });
  return TriggerIndexResponseSchema.parse(data).job;
}

export async function fetchRepositoryStatus(
  accessToken: string,
  repositoryId: string,
): Promise<RepositoryStatusResponse> {
  const data = await apiRequest<unknown>(`/api/v1/repositories/${repositoryId}/status`, {
    accessToken,
  });
  return RepositoryStatusResponseSchema.parse(data);
}

export async function fetchRepositoryFiles(
  accessToken: string,
  repositoryId: string,
): Promise<RepositoryFileSummary[]> {
  const data = await apiRequest<unknown>(`/api/v1/repositories/${repositoryId}/files`, {
    accessToken,
  });
  return RepositoryFilesResponseSchema.parse(data).files;
}

export async function fetchRepositoryFile(
  accessToken: string,
  repositoryId: string,
  fileId: string,
): Promise<RepositoryFileDetail> {
  const data = await apiRequest<unknown>(`/api/v1/repositories/${repositoryId}/files/${fileId}`, {
    accessToken,
  });
  return RepositoryFileDetailResponseSchema.parse(data).file;
}

export async function askRepositoryQuestion(
  accessToken: string,
  repositoryId: string,
  payload: ChatRequest,
  signal?: AbortSignal,
): Promise<ChatResponse> {
  const data = await apiRequest<unknown>(`/api/v1/repositories/${repositoryId}/chat`, {
    method: 'POST',
    accessToken,
    body: payload,
    signal,
  });
  return ChatResponseSchema.parse(data);
}

export async function fetchConversations(
  accessToken: string,
  repositoryId: string,
): Promise<Conversation[]> {
  const data = await apiRequest<unknown>(`/api/v1/repositories/${repositoryId}/conversations`, {
    accessToken,
  });
  return ConversationsListResponseSchema.parse(data).conversations;
}

export async function fetchConversationMessages(
  accessToken: string,
  conversationId: string,
): Promise<ConversationMessagesResponse> {
  const data = await apiRequest<unknown>(`/api/v1/conversations/${conversationId}/messages`, {
    accessToken,
  });
  return ConversationMessagesResponseSchema.parse(data);
}
