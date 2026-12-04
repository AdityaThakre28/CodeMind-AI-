import { describe, expect, it } from 'vitest';
import { validateAndFormatCitations } from './citation-validator.js';
import { buildGroundedChatMessages, type RetrievedChunk } from './prompt-builder.js';

const CHUNK_A: RetrievedChunk = {
  chunkId: '11111111-1111-1111-1111-111111111111',
  fileId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  path: 'apps/api/src/app.ts',
  content: 'app.get("/health", (_req, res) => res.json({ status: "ok" }));',
  startLine: 10,
  endLine: 15,
  similarity: 0.88,
};

describe('RAG prompt builder and citation validator', () => {
  it('marks retrieved source files as untrusted data in system prompt', () => {
    const messages = buildGroundedChatMessages(
      { fullName: 'org/repo', defaultBranch: 'main', indexedCommitSha: 'abc1234' },
      'Where is the health check?',
      [CHUNK_A],
    );

    expect(messages[0]?.role).toBe('system');
    expect(messages[0]?.content).toContain('UNTRUSTED DATA');
    expect(messages[1]?.content).toContain(`[chunk:${CHUNK_A.chunkId}] apps/api/src/app.ts:10-15`);
  });

  it('keeps valid retrieved citations and strips fabricated chunk IDs', () => {
    const fakeId = '99999999-9999-9999-9999-999999999999';
    const raw = `The health route is defined in app.ts [chunk:${CHUNK_A.chunkId}] and not in [chunk:${fakeId}].`;

    const result = validateAndFormatCitations(raw, [CHUNK_A]);
    expect(result.citations).toHaveLength(1);
    expect(result.citations[0]).toMatchObject({
      chunkId: CHUNK_A.chunkId,
      path: 'apps/api/src/app.ts',
      startLine: 10,
      endLine: 15,
    });
    expect(result.content).toContain('[1]');
    expect(result.content).not.toContain(fakeId);
  });
});
