import type {
  EmbeddingProvider,
  TextGenerationMessage,
  TextGenerationProvider,
  TextGenerationResult,
} from '@codemind/shared';
import { AppError } from '../lib/errors.js';

export class OpenAIQueryEmbeddingAdapter implements EmbeddingProvider {
  public readonly model: string;
  public readonly dimensions = 1536;
  private readonly apiKey: string;

  constructor(apiKey: string | undefined, model = 'text-embedding-3-small') {
    if (!apiKey) {
      throw new AppError(
        503,
        'CONFIG_MISSING',
        'EMBEDDING_API_KEY is not configured on the server',
      );
    }
    this.apiKey = apiKey;
    this.model = model;
  }

  async embedTexts(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        input: texts,
      }),
    });

    if (res.status === 429) {
      throw new AppError(429, 'PROVIDER_RATE_LIMITED', 'Embedding provider rate limit reached');
    }

    if (!res.ok) {
      throw new AppError(502, 'PROVIDER_ERROR', `Embedding provider returned status ${res.status}`);
    }

    const json = (await res.json()) as {
      data: Array<{ index: number; embedding: number[] }>;
    };
    return [...json.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
  }
}

export class OpenAITextGenerationAdapter implements TextGenerationProvider {
  public readonly provider = 'openai';
  public readonly model: string;
  private readonly apiKey: string;

  constructor(apiKey: string | undefined, model = 'gpt-4o-mini') {
    if (!apiKey) {
      throw new AppError(503, 'CONFIG_MISSING', 'LLM_API_KEY is not configured on the server');
    }
    this.apiKey = apiKey;
    this.model = model;
  }

  async generate(messages: TextGenerationMessage[]): Promise<TextGenerationResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);

    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          temperature: 0.1,
          max_tokens: 1500,
        }),
        signal: controller.signal,
      });

      if (res.status === 429) {
        throw new AppError(429, 'PROVIDER_RATE_LIMITED', 'LLM provider rate limit reached');
      }

      if (!res.ok) {
        throw new AppError(502, 'PROVIDER_ERROR', `LLM provider returned status ${res.status}`);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };

      const content = json.choices?.[0]?.message?.content?.trim() ?? '';
      return {
        content,
        inputTokens: json.usage?.prompt_tokens ?? null,
        outputTokens: json.usage?.completion_tokens ?? null,
      };
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new AppError(504, 'LLM_TIMEOUT', 'Model request timed out. Please retry.');
      }
      throw new AppError(502, 'PROVIDER_ERROR', 'Failed to generate model response');
    } finally {
      clearTimeout(timeout);
    }
  }
}
