import type { EmbeddingProvider } from '@codemind/shared';

const DEFAULT_BATCH_SIZE = 64;
const MAX_RETRIES = 3;

export class OpenAIEmbeddingAdapter implements EmbeddingProvider {
  public readonly model: string;
  public readonly dimensions = 1536;
  private readonly apiKey: string;

  constructor(apiKey: string, model = 'text-embedding-3-small') {
    if (!apiKey) {
      throw new Error('EMBEDDING_API_KEY is required for OpenAIEmbeddingAdapter');
    }
    this.apiKey = apiKey;
    this.model = model;
  }

  async embedTexts(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const results: number[][] = [];
    for (let i = 0; i < texts.length; i += DEFAULT_BATCH_SIZE) {
      const batch = texts.slice(i, i + DEFAULT_BATCH_SIZE);
      const batchVectors = await this.embedBatchWithRetry(batch);
      results.push(...batchVectors);
    }
    return results;
  }

  private async embedBatchWithRetry(batch: string[]): Promise<number[][]> {
    let attempt = 0;
    while (true) {
      attempt++;
      const res = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          input: batch,
        }),
      });

      if (res.ok) {
        const json = (await res.json()) as {
          data: Array<{ index: number; embedding: number[] }>;
        };
        const sorted = [...json.data].sort((a, b) => a.index - b.index);
        return sorted.map((item) => item.embedding);
      }

      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= MAX_RETRIES) {
        const errText = await res.text().catch(() => '');
        throw new Error(
          `OpenAI embedding request failed (${res.status}): ${errText.slice(0, 200)}`,
        );
      }

      const delayMs = 1000 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
