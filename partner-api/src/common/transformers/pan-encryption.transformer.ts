import type { ValueTransformer } from 'typeorm';
import { encryptPan, decryptPan } from '../utils/pan-encryption.util.js';

/** Automatically encrypts and decrypts PAN during database operations. */
export const panEncryptionTransformer: ValueTransformer = {
  to(value: string | null | undefined): string | null | undefined {
    return value == null ? value : encryptPan(value);
  },

  from(value: string | null | undefined): string | null | undefined {
    return value == null ? value : decryptPan(value);
  },
};
