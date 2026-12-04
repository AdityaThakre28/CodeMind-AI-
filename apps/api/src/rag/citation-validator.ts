import type { Citation } from '@codemind/shared';
import type { RetrievedChunk } from './prompt-builder.js';

const CHUNK_TAG_REGEX = /\[chunk:([0-9a-fA-F-]{36})\]/g;

export interface ValidatedAnswer {
  content: string;
  citations: Citation[];
}

export function validateAndFormatCitations(
  rawAnswer: string,
  retrievedChunks: RetrievedChunk[],
): ValidatedAnswer {
  const chunkMap = new Map<string, RetrievedChunk>();
  for (const chunk of retrievedChunks) {
    chunkMap.set(chunk.chunkId.toLowerCase(), chunk);
  }

  const citationOrder = new Map<string, number>();
  const citations: Citation[] = [];

  const formatted = rawAnswer.replace(CHUNK_TAG_REGEX, (_match, rawId: string) => {
    const key = rawId.toLowerCase();
    const chunk = chunkMap.get(key);
    if (!chunk) {
      // Strip fabricated or non-retrieved chunk references.
      return '';
    }

    let index = citationOrder.get(key);
    if (index === undefined) {
      index = citations.length + 1;
      citationOrder.set(key, index);
      citations.push({
        chunkId: chunk.chunkId,
        fileId: chunk.fileId,
        path: chunk.path,
        startLine: chunk.startLine,
        endLine: chunk.endLine,
        similarity: chunk.similarity,
        snippet: chunk.content.slice(0, 240),
      });
    }

    return `[${index}]`;
  });

  return {
    content: formatted.replace(/\s{2,}/g, ' ').trim(),
    citations,
  };
}
