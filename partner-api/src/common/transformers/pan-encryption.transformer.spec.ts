import { randomBytes } from 'node:crypto';
import { panEncryptionTransformer } from './pan-encryption.transformer.js';

describe('PAN encryption transformer', () => {
  const pan = 'ABCDE1234F';
  const encryptionKey = randomBytes(32).toString('hex');

  beforeEach(() => {
    vi.stubEnv('PAN_ENCRYPTION_KEY', encryptionKey);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('should encrypt PAN before saving', () => {
    const encrypted = panEncryptionTransformer.to(pan);

    expect(encrypted).not.toBe(pan);
    expect(encrypted).toMatch(/^v1:/);
  });

  it('should decrypt PAN when reading', () => {
    const encrypted = panEncryptionTransformer.to(pan);

    expect(panEncryptionTransformer.from(encrypted)).toBe(pan);
  });

  it('should preserve null when saving', () => {
    expect(panEncryptionTransformer.to(null)).toBeNull();
  });

  it('should preserve null when reading', () => {
    expect(panEncryptionTransformer.from(null)).toBeNull();
  });

  it('should preserve undefined when saving', () => {
    expect(panEncryptionTransformer.to(undefined)).toBeUndefined();
  });

  it('should preserve undefined when reading', () => {
    expect(panEncryptionTransformer.from(undefined)).toBeUndefined();
  });

  it('should reject plaintext PAN when reading', () => {
    expect(() => panEncryptionTransformer.from(pan)).toThrow(
      'Invalid encrypted PAN format',
    );
  });
});
