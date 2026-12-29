import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const VERSION = 'v1';

/** Retrieves and validates the PAN encryption key. */
function getEncryptionKey(): Buffer {
  const key = process.env.PAN_ENCRYPTION_KEY;

  if (!key || !/^[a-fA-F0-9]{64}$/.test(key)) {
    throw new Error('Invalid PAN encryption key');
  }

  return Buffer.from(key, 'hex');
}

/** Encrypts PAN using AES-256-GCM and a random IV. */
export function encryptPan(pan: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);

  const cipher = createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  const encrypted = Buffer.concat([cipher.update(pan, 'utf8'), cipher.final()]);

  const authTag = cipher.getAuthTag();

  return [
    VERSION,
    iv.toString('hex'),
    authTag.toString('hex'),
    encrypted.toString('hex'),
  ].join(':');
}

/** Decrypts PAN and verifies its authentication tag. */
export function decryptPan(value: string): string {
  const parts = value.split(':');

  if (parts.length !== 4) {
    throw new Error('Invalid encrypted PAN format');
  }

  const [version, ivHex, authTagHex, encryptedHex] = parts;

  if (
    version !== VERSION ||
    !/^[a-fA-F0-9]{24}$/.test(ivHex) ||
    !/^[a-fA-F0-9]{32}$/.test(authTagHex) ||
    !/^(?:[a-fA-F0-9]{2})+$/.test(encryptedHex)
  ) {
    throw new Error('Invalid encrypted PAN format');
  }

  const decipher = createDecipheriv(
    ALGORITHM,
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex'),
    { authTagLength: AUTH_TAG_LENGTH },
  );

  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, 'hex')),
    decipher.final(),
  ]).toString('utf8');
}
