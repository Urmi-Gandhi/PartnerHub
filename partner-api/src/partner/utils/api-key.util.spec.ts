import { generateApiKey, hashApiKey } from './api-key.util.js';

describe('API key utilities', () => {
  it('should generate an API key with the expected format', () => {
    const apiKey = generateApiKey();

    expect(apiKey).toMatch(/^ph_[a-f0-9]{64}$/);
  });

  it('should generate unique API keys', () => {
    expect(generateApiKey()).not.toBe(generateApiKey());
  });

  it('should generate a consistent SHA-256 hash', () => {
    const apiKey = generateApiKey();

    const hash = hashApiKey(apiKey);

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashApiKey(apiKey)).toBe(hash);
    expect(hash).not.toBe(apiKey);
  });

  it('should generate different hashes for different keys', () => {
    expect(hashApiKey('key-one')).not.toBe(hashApiKey('key-two'));
  });
});
