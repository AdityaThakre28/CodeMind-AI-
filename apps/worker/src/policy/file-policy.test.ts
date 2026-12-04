import { describe, expect, it } from 'vitest';
import {
  classifyRepositoryPath,
  containsSecretPattern,
  INDEXING_LIMITS,
  isLikelyBinary,
} from './file-policy.js';

describe('file policy', () => {
  it('allows standard source and config files', () => {
    const res = classifyRepositoryPath('apps/api/src/index.ts', 1200);
    expect(res.allowed).toBe(true);
    expect(res.language).toBe('typescript');
    expect(res.extension).toBe('.ts');
  });

  it('rejects ignored directories, lockfiles, and .env files', () => {
    expect(classifyRepositoryPath('node_modules/pkg/index.js', 100).allowed).toBe(false);
    expect(classifyRepositoryPath('.git/HEAD', 40).allowed).toBe(false);
    expect(classifyRepositoryPath('pnpm-lock.yaml', 1000).allowed).toBe(false);
    expect(classifyRepositoryPath('.env', 100).allowed).toBe(false);
    expect(classifyRepositoryPath('.env.example', 100).allowed).toBe(true);
  });

  it('rejects oversized files', () => {
    const res = classifyRepositoryPath('src/big.ts', INDEXING_LIMITS.maxFileBytes + 1);
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('exceeds_max_file_size');
  });

  it('detects binary buffers and secret patterns', () => {
    expect(isLikelyBinary(Buffer.from([0x61, 0x00, 0x62]))).toBe(true);
    expect(isLikelyBinary(Buffer.from('const x = 1;', 'utf8'))).toBe(false);

    expect(containsSecretPattern('OPENAI_KEY=sk-1234567890abcdefghijklmno')).toBe(true);
    expect(containsSecretPattern('const greeting = "hello world";')).toBe(false);
  });
});
