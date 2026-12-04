import { describe, expect, it } from 'vitest';
import { chunkTextWithLines } from './chunker.js';

describe('chunkTextWithLines', () => {
  it('returns empty array for blank content', () => {
    expect(chunkTextWithLines('   \n\n  ')).toEqual([]);
  });

  it('preserves accurate 1-based line ranges and overlaps across chunks', () => {
    const lines = Array.from({ length: 150 }, (_, i) => `const line${i + 1} = ${i + 1};`);
    const chunks = chunkTextWithLines(lines.join('\n'), {
      maxLinesPerChunk: 60,
      overlapLines: 10,
      maxCharsPerChunk: 10000,
    });

    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks[0]?.startLine).toBe(1);
    expect(chunks[0]?.endLine).toBe(60);
    expect(chunks[1]?.startLine).toBe(51);
    expect(chunks[1]?.endLine).toBe(110);
    expect(chunks[chunks.length - 1]?.endLine).toBe(150);
  });
});
