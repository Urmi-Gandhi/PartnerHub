import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { BankWebhookGuard } from './bank-webhook.guard.js';
import type { WebhookSignatureService } from '../webhook-signature.service.js';

describe('BankWebhookGuard', () => {
  let guard: BankWebhookGuard;

  const verifyBankSignature = vi.fn();

  const rawBody = Buffer.from('{"amount":50000000}');

  /** Creates a mock HTTP execution context. */
  function createContext(
    signature: string | string[] | undefined,
    body: Buffer | undefined = rawBody,
  ): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {
            'x-webhook-signature': signature,
          },
          rawBody: body,
        }),
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    vi.resetAllMocks();

    const signatureService = {
      verifyBankSignature,
    } as unknown as WebhookSignatureService;

    guard = new BankWebhookGuard(signatureService);
  });

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('should allow a valid signature', () => {
    verifyBankSignature.mockReturnValue(true);

    const context = createContext('valid-signature');

    expect(guard.canActivate(context)).toBe(true);

    expect(verifyBankSignature).toHaveBeenCalledWith(
      rawBody,
      'valid-signature',
    );
  });

  it('should reject a missing signature', () => {
    const context = createContext(undefined);

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);

    expect(verifyBankSignature).not.toHaveBeenCalled();
  });

  it('should reject multiple signature header values', () => {
    const context = createContext(['signature-one', 'signature-two']);

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('should reject a missing raw body', () => {
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {
            'x-webhook-signature': 'valid-signature',
          },
          rawBody: undefined,
        }),
      }),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);

    expect(verifyBankSignature).not.toHaveBeenCalled();
  });

  it('should reject an invalid signature', () => {
    verifyBankSignature.mockReturnValue(false);

    const context = createContext('invalid-signature');

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });
});
