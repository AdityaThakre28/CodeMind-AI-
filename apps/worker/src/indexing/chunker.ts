import crypto from 'node:crypto';

export interface CodeChunkDraft {
  chunkIndex: number;
  content: string;
  startLine: number;
  endLine: number;
  tokenCount: number;
  contentHash: string;
}

export interface ChunkingOptions {
  maxLinesPerChunk?: number;
  overlapLines?: number;
  maxCharsPerChunk?: number;
}

export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function chunkTextWithLines(
  rawText: string,
  options: ChunkingOptions = {},
): CodeChunkDraft[] {
  const maxLines = options.maxLinesPerChunk ?? 100;
  const overlapLines = options.overlapLines ?? 15;
  const maxChars = options.maxCharsPerChunk ?? 3200;

  const normalized = normalizeLineEndings(rawText);
  if (normalized.trim().length === 0) {
    return [];
  }

  const lines = normalized.split('\n');
  const chunks: CodeChunkDraft[] = [];

  let startIdx = 0;
  let chunkIndex = 0;

  while (startIdx < lines.length) {
    let endIdx = startIdx;
    let charCount = 0;

    while (endIdx < lines.length && endIdx - startIdx < maxLines) {
      const lineLen = (lines[endIdx] ?? '').length + 1;
      if (endIdx > startIdx && charCount + lineLen > maxChars) {
        break;
      }
      charCount += lineLen;
      endIdx++;
    }

    const slice = lines.slice(startIdx, endIdx);
    const content = slice.join('\n');
    const startLine = startIdx + 1;
    const endLine = endIdx;

    if (content.trim().length > 0) {
      chunks.push({
        chunkIndex,
        content,
        startLine,
        endLine,
        tokenCount: estimateTokens(content),
        contentHash: crypto.createHash('sha256').update(content).digest('hex'),
      });
      chunkIndex++;
    }

    if (endIdx >= lines.length) {
      break;
    }

    const nextStart = endIdx - overlapLines;
    startIdx = nextStart > startIdx ? nextStart : endIdx;
  }

  return chunks;
}
