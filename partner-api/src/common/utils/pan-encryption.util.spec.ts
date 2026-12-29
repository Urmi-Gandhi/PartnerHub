import { randomBytes } from 'node:crypto';
import { encryptPan, decryptPan } from './pan-encryption.util.js';

describe('PAN encryption utility', () => {
  const pan = 'ABCDE1234F';
  const encryptionKey = randomBytes(32).toString('hex');

  beforeEach(() => {
    vi.stubEnv('PAN_ENCRYPTION_KEY', encryptionKey);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('should encrypt PAN', () => {
    const encrypted = encryptPan(pan);

    expect(encrypted).not.toBe(pan);
    expect(encrypted).not.toContain(pan);
    expect(encrypted.startsWith('v1:')).toBe(true);
  });

  it('should decrypt PAN to its original value', () => {
    expect(decryptPan(encryptPan(pan))).toBe(pan);
  });

  it('should generate different ciphertext for the same PAN', () => {
    const first = encryptPan(pan);
    const second = encryptPan(pan);

    expect(first).not.toBe(second);
    expect(decryptPan(first)).toBe(pan);
    expect(decryptPan(second)).toBe(pan);
  });

  it('should reject an invalid encryption key', () => {
    vi.stubEnv('PAN_ENCRYPTION_KEY', 'invalid-key');

    expect(() => encryptPan(pan)).toThrow('Invalid PAN encryption key');
  });

  it('should reject a missing encryption key', () => {
    vi.stubEnv('PAN_ENCRYPTION_KEY', undefined);

    expect(() => encryptPan(pan)).toThrow('Invalid PAN encryption key');
  });

  it('should reject decryption with a different key', () => {
    const encrypted = encryptPan(pan);

    vi.stubEnv('PAN_ENCRYPTION_KEY', randomBytes(32).toString('hex'));

    expect(() => decryptPan(encrypted)).toThrow();
  });

  it('should reject invalid encrypted data', () => {
    expect(() => decryptPan('invalid-data')).toThrow(
      'Invalid encrypted PAN format',
    );
  });

  it('should reject tampered ciphertext', () => {
    const parts = encryptPan(pan).split(':');
    const ciphertext = Buffer.from(parts[3], 'hex');

    ciphertext[0] ^= 1;
    parts[3] = ciphertext.toString('hex');

    expect(() => decryptPan(parts.join(':'))).toThrow();
  });

  it('should reject a tampered authentication tag', () => {
    const parts = encryptPan(pan).split(':');
    const authTag = Buffer.from(parts[2], 'hex');

    authTag[0] ^= 1;
    parts[2] = authTag.toString('hex');

    expect(() => decryptPan(parts.join(':'))).toThrow();
  });
});
