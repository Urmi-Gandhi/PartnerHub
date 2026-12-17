import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { WebhookSignatureService } from './webhook-signature.service.js';

describe('WebhookSignatureService', () => {
  let service: WebhookSignatureService;

  const secret = 'partnerhub-local-secret';

  const payload = Buffer.from(
    JSON.stringify({
      id: 'test-event-001',
      event: 'disbursement.success',
      data: {
        amount: 50000000,
      },
    }),
  );

  /** Generates a valid test signature. */
  function generateSignature(body: Buffer): string {
    return createHmac('sha256', secret).update(body).digest('hex');
  }

  beforeEach(() => {
    const configService = {
      getOrThrow: vi.fn().mockReturnValue(secret),
    } as unknown as ConfigService;

    service = new WebhookSignatureService(configService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should accept a valid signature', () => {
    const signature = generateSignature(payload);

    expect(service.verifyBankSignature(payload, signature)).toBe(true);
  });

  it('should reject an invalid signature', () => {
    const signature = 'a'.repeat(64);

    expect(service.verifyBankSignature(payload, signature)).toBe(false);
  });

  it('should reject a tampered payload', () => {
    const signature = generateSignature(payload);

    const tamperedPayload = Buffer.from(
      payload.toString().replace('50000000', '90000000'),
    );

    expect(service.verifyBankSignature(tamperedPayload, signature)).toBe(false);
  });

  it('should reject an empty signature', () => {
    expect(service.verifyBankSignature(payload, '')).toBe(false);
  });

  it('should reject a signature with incorrect length', () => {
    expect(service.verifyBankSignature(payload, 'abc123')).toBe(false);
  });

  it('should reject non-hexadecimal signatures', () => {
    expect(service.verifyBankSignature(payload, 'z'.repeat(64))).toBe(false);
  });

  it('should reject a signature generated with another secret', () => {
    const signature = createHmac('sha256', 'wrong-secret')
      .update(payload)
      .digest('hex');

    expect(service.verifyBankSignature(payload, signature)).toBe(false);
  });

  it('should accept an uppercase hexadecimal signature', () => {
    const signature = generateSignature(payload).toUpperCase();

    expect(service.verifyBankSignature(payload, signature)).toBe(true);
  });

  it('should reject a payload with modified whitespace', () => {
    const signature = generateSignature(payload);

    const modifiedPayload = Buffer.from(
      JSON.stringify(JSON.parse(payload.toString()), null, 2),
    );

    expect(service.verifyBankSignature(modifiedPayload, signature)).toBe(false);
  });
});
