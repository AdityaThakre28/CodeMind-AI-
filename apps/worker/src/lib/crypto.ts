import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

function parseKey(rawKey: string | undefined): Buffer {
  if (!rawKey || rawKey.trim().length === 0) {
    throw new Error('TOKEN_ENCRYPTION_KEY is not configured');
  }
  const trimmed = rawKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  const b64 = Buffer.from(trimmed, 'base64');
  if (b64.length === 32) {
    return b64;
  }
  throw new Error('TOKEN_ENCRYPTION_KEY must be a 32-byte base64 or 64-character hex string');
}

export function decryptSecret(payload: string, rawKey: string | undefined): string {
  const key = parseKey(rawKey);
  const parts = payload.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted token payload');
  }
  const [ivB64, tagB64, cipherB64] = parts;
  if (!ivB64 || !tagB64 || !cipherB64) {
    throw new Error('Malformed encrypted token payload');
  }
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
