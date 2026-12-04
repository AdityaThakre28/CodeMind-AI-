import type { ApiEnv, ChatResponse, Citation, Conversation, Message } from '@codemind/shared';
import { AppError } from '../lib/errors.js';
import { createSupabaseAdminClient, createSupabaseUserClient } from '../lib/supabase.js';
import { OpenAIQueryEmbeddingAdapter, OpenAITextGenerationAdapter } from '../providers/openai.js';
import { validateAndFormatCitations } from '../rag/citation-validator.js';
import { buildGroundedChatMessages, type RetrievedChunk } from '../rag/prompt-builder.js';
import { getUserRepository } from './repositories.js';

interface ConversationRow {
  id: string;
  repository_id: string;
  user_id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model_provider: string | null;
  model_name: string | null;
  latency_ms: number | null;
  created_at: string;
}

interface CitationJoinRow {
  message_id: string;
  chunk_id: string;
  code_chunks: {
    id: string;
    file_id: string;
    start_line: number;
    end_line: number;
    content: string;
    repository_files: {
      path: string;
    } | null;
  } | null;
}

interface MatchChunkRpcRow {
  chunk_id: string;
  file_id: string;
  path: string;
  content: string;
  start_line: number;
  end_line: number;
  similarity: number;
}

function mapConversationRow(row: ConversationRow): Conversation {
  return {
    id: row.id,
    repositoryId: row.repository_id,
    userId: row.user_id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessageRow(row: MessageRow, citations: Citation[] = []): Message {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role === 'assistant' ? 'assistant' : 'user',
    content: row.content,
    modelProvider: row.model_provider,
    modelName: row.model_name,
    latencyMs: row.latency_ms,
    citations,
    createdAt: row.created_at,
  };
}

export async function listRepositoryConversations(
  env: ApiEnv,
  userId: string,
  accessToken: string,
  repositoryId: string,
): Promise<Conversation[]> {
  await getUserRepository(env, userId, accessToken, repositoryId);
  const supabase = createSupabaseUserClient(env, accessToken);

  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .eq('repository_id', repositoryId)
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .returns<ConversationRow[]>();

  if (error) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to list conversations');
  }

  return (data ?? []).map(mapConversationRow);
}

export async function getConversationMessages(
  env: ApiEnv,
  userId: string,
  accessToken: string,
  conversationId: string,
): Promise<{ conversation: Conversation; messages: Message[] }> {
  const supabase = createSupabaseUserClient(env, accessToken);

  const { data: convRow, error: convErr } = await supabase
    .from('conversations')
    .select('*')
    .eq('id', conversationId)
    .eq('user_id', userId)
    .maybeSingle<ConversationRow>();

  if (convErr) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to load conversation');
  }
  if (!convRow) {
    throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
  }

  const { data: msgRows, error: msgErr } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', convRow.id)
    .in('role', ['user', 'assistant'])
    .order('created_at', { ascending: true })
    .returns<MessageRow[]>();

  if (msgErr) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to load messages');
  }

  const messageIds = (msgRows ?? []).map((m) => m.id);
  const citationsByMsg = new Map<string, Citation[]>();

  if (messageIds.length > 0) {
    const { data: citRows } = await supabase
      .from('message_citations')
      .select(
        'message_id, chunk_id, code_chunks(id, file_id, start_line, end_line, content, repository_files(path))',
      )
      .in('message_id', messageIds)
      .returns<CitationJoinRow[]>();

    for (const row of citRows ?? []) {
      const chunk = row.code_chunks;
      if (!chunk || !chunk.repository_files) continue;
      const list = citationsByMsg.get(row.message_id) ?? [];
      list.push({
        chunkId: chunk.id,
        fileId: chunk.file_id,
        path: chunk.repository_files.path,
        startLine: chunk.start_line,
        endLine: chunk.end_line,
        snippet: chunk.content.slice(0, 240),
      });
      citationsByMsg.set(row.message_id, list);
    }
  }

  return {
    conversation: mapConversationRow(convRow),
    messages: (msgRows ?? []).map((m) => mapMessageRow(m, citationsByMsg.get(m.id) ?? [])),
  };
}

export async function askRepositoryQuestion(
  env: ApiEnv,
  userId: string,
  accessToken: string,
  repositoryId: string,
  question: string,
  conversationId?: string,
): Promise<ChatResponse> {
  const repo = await getUserRepository(env, userId, accessToken, repositoryId);
  if (repo.indexingStatus !== 'ready' && repo.indexingStatus !== 'partial') {
    throw new AppError(
      400,
      'REPOSITORY_NOT_INDEXED',
      'Index this repository before asking questions',
    );
  }

  const supabase = createSupabaseUserClient(env, accessToken);
  let convRow: ConversationRow | null = null;

  if (conversationId) {
    const { data, error } = await supabase
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .eq('repository_id', repo.id)
      .eq('user_id', userId)
      .maybeSingle<ConversationRow>();

    if (error) {
      throw new AppError(500, 'DATABASE_ERROR', 'Failed to load conversation');
    }
    if (!data) {
      throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
    }
    convRow = data;
  } else {
    const title = question.slice(0, 80);
    const { data, error } = await supabase
      .from('conversations')
      .insert({
        repository_id: repo.id,
        user_id: userId,
        title,
      })
      .select('*')
      .single<ConversationRow>();

    if (error || !data) {
      throw new AppError(500, 'DATABASE_ERROR', 'Failed to create conversation');
    }
    convRow = data;
  }

  const { data: userMsgRow, error: userMsgErr } = await supabase
    .from('messages')
    .insert({
      conversation_id: convRow.id,
      role: 'user',
      content: question,
    })
    .select('*')
    .single<MessageRow>();

  if (userMsgErr || !userMsgRow) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to save user message');
  }

  const embeddingAdapter = new OpenAIQueryEmbeddingAdapter(
    env.EMBEDDING_API_KEY,
    env.EMBEDDING_MODEL,
  );
  const llmAdapter = new OpenAITextGenerationAdapter(env.LLM_API_KEY, env.LLM_MODEL);

  const startedAt = Date.now();
  const [queryVector] = await embeddingAdapter.embedTexts([question]);
  if (!queryVector || queryVector.length === 0) {
    throw new AppError(502, 'PROVIDER_ERROR', 'Failed to generate query embedding');
  }

  const admin = createSupabaseAdminClient(env);
  const { data: matchedRows, error: rpcErr } = await admin.rpc('match_code_chunks', {
    query_embedding: JSON.stringify(queryVector),
    target_repository_id: repo.id,
    match_count: 8,
    similarity_threshold: 0.15,
  });

  if (rpcErr) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to retrieve repository code chunks');
  }

  const retrievedChunks: RetrievedChunk[] = ((matchedRows as MatchChunkRpcRow[] | null) ?? []).map(
    (r) => ({
      chunkId: r.chunk_id,
      fileId: r.file_id,
      path: r.path,
      content: r.content,
      startLine: r.start_line,
      endLine: r.end_line,
      similarity: r.similarity,
    }),
  );

  let answerContent: string;
  let validatedCitations: Citation[] = [];
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;

  if (retrievedChunks.length === 0) {
    answerContent =
      'I could not find relevant indexed source code in this repository to answer that question with evidence. Try rephrasing with specific file, symbol, or module names, or verify the relevant files were not skipped during indexing.';
  } else {
    const promptMessages = buildGroundedChatMessages(
      {
        fullName: repo.fullName,
        defaultBranch: repo.defaultBranch,
        indexedCommitSha: repo.indexedCommitSha,
      },
      question,
      retrievedChunks,
    );
    const generated = await llmAdapter.generate(promptMessages);
    const validated = validateAndFormatCitations(generated.content, retrievedChunks);
    answerContent =
      validated.content ||
      'I could not produce a grounded answer from the retrieved repository chunks.';
    validatedCitations = validated.citations;
    inputTokens = generated.inputTokens;
    outputTokens = generated.outputTokens;
  }

  const latencyMs = Date.now() - startedAt;

  const { data: assistantMsgRow, error: assistantErr } = await admin
    .from('messages')
    .insert({
      conversation_id: convRow.id,
      role: 'assistant',
      content: answerContent,
      model_provider: llmAdapter.provider,
      model_name: llmAdapter.model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      latency_ms: latencyMs,
    })
    .select('*')
    .single<MessageRow>();

  if (assistantErr || !assistantMsgRow) {
    throw new AppError(500, 'DATABASE_ERROR', 'Failed to save assistant response');
  }

  if (validatedCitations.length > 0) {
    await admin.from('message_citations').insert(
      validatedCitations.map((c) => ({
        message_id: assistantMsgRow.id,
        chunk_id: c.chunkId,
      })),
    );
  }

  await supabase
    .from('conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', convRow.id);

  return {
    conversation: mapConversationRow(convRow),
    userMessage: mapMessageRow(userMsgRow, []),
    assistantMessage: mapMessageRow(assistantMsgRow, validatedCitations),
  };
}
