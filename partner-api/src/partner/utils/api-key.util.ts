import { createHash, randomBytes } from 'node:crypto';

/** Generates a cryptographically secure partner API key. */
export function generateApiKey(): string {
  return `ph_${randomBytes(32).toString('hex')}`;
}

/** Generates a SHA-256 hash of the API key. */
export function hashApiKey(apiKey: string): string {
  return createHash('sha256').update(apiKey).digest('hex');
}
