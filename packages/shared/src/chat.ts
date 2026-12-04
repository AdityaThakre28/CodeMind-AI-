import { z } from 'zod';

export const CitationSchema = z.object({
  chunkId: z.string().uuid(),
  fileId: z.string().uuid(),
  path: z.string(),
  startLine: z.number().int().min(1),
  endLine: z.number().int().min(1),
  similarity: z.number().optional(),
  snippet: z.string().optional(),
});

export type Citation = z.infer<typeof CitationSchema>;

export const ConversationSchema = z.object({
  id: z.string().uuid(),
  repositoryId: z.string().uuid(),
  userId: z.string().uuid(),
  title: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Conversation = z.infer<typeof ConversationSchema>;

export const MessageSchema = z.object({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  modelProvider: z.string().nullable(),
  modelName: z.string().nullable(),
  latencyMs: z.number().int().nullable(),
  citations: z.array(CitationSchema),
  createdAt: z.string(),
});

export type Message = z.infer<typeof MessageSchema>;

export const ChatRequestSchema = z.object({
  question: z.string().trim().min(1).max(4000),
  conversationId: z.string().uuid().optional(),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const ChatResponseSchema = z.object({
  conversation: ConversationSchema,
  userMessage: MessageSchema,
  assistantMessage: MessageSchema,
});

export type ChatResponse = z.infer<typeof ChatResponseSchema>;

export const ConversationsListResponseSchema = z.object({
  conversations: z.array(ConversationSchema),
});

export type ConversationsListResponse = z.infer<typeof ConversationsListResponseSchema>;

export const ConversationMessagesResponseSchema = z.object({
  conversation: ConversationSchema,
  messages: z.array(MessageSchema),
});

export type ConversationMessagesResponse = z.infer<typeof ConversationMessagesResponseSchema>;

export interface TextGenerationMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface TextGenerationResult {
  content: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface TextGenerationProvider {
  readonly provider: string;
  readonly model: string;
  generate(messages: TextGenerationMessage[]): Promise<TextGenerationResult>;
}
