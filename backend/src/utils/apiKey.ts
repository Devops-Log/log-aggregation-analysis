import crypto from 'crypto';

const KEY_PREFIX = 'cl_live_';

export interface GeneratedApiKey {
  rawKey: string;
  apiKeyHash: string;
  apiKeyPrefix: string;
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
}

export function isValidApiKeyFormat(rawKey: string): boolean {
  return /^cl_live_[a-f0-9]{32}$/i.test(rawKey.trim());
}

export function generateApiKey(): GeneratedApiKey {
  const randomHex = crypto.randomBytes(16).toString('hex');
  const rawKey = `${KEY_PREFIX}${randomHex}`;
  return {
    rawKey,
    apiKeyHash: hashApiKey(rawKey),
    apiKeyPrefix: rawKey.slice(0, 12), // e.g. cl_live_a1b2
  };
}
