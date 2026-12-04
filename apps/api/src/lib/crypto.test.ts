import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, signStatePayload, verifyStatePayload } from './crypto.js';
import { AppError } from './errors.js';

const TEST_HEX_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

describe('crypto helpers', () => {
  it('encrypts and decrypts secrets round-trip with AES-256-GCM', () => {
    const token = 'gho_example_secret_token_value';
    const encrypted = encryptSecret(token, TEST_HEX_KEY);
    expect(encrypted).not.toContain(token);
    expect(decryptSecret(encrypted, TEST_HEX_KEY)).toBe(token);
  });

  it('throws CONFIG_MISSING when encryption key is missing', () => {
    expect(() => encryptSecret('abc', undefined)).toThrowError(AppError);
  });

  it('signs and verifies OAuth state payloads and rejects tampering', () => {
    const signed = signStatePayload({ userId: 'u1', exp: 9999999999 }, TEST_HEX_KEY);
    const verified = verifyStatePayload<{ userId: string; exp: number }>(signed, TEST_HEX_KEY);
    expect(verified?.userId).toBe('u1');

    const tampered = `${signed.slice(0, -1)}x`;
    expect(verifyStatePayload(tampered, TEST_HEX_KEY)).toBeNull();
  });
});
