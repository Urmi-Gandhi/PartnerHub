import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { HttpService } from '@nestjs/axios';
import type { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { of, throwError } from 'rxjs';
import { PartnerNotificationService } from './partner-notification.service.js';
import type { PartnerDisbursementNotification } from './interfaces/partner-notification.interface.js';

describe('PartnerNotificationService', () => {
  let service: PartnerNotificationService;

  const post = vi.fn();

  const webhookUrl = 'http://localhost:5000/webhooks';
  const webhookSecret = 'partnerhub-partner-local-secret';

  const notification: PartnerDisbursementNotification = {
    id: 'event-001',
    event: 'disbursement.success',
    data: {
      loanId: 'loan-001',
      partnerLoanRef: 'DAY9-TEST-001',
      status: 'DISBURSED',
      amount: 50000000,
      utr: 'UTR123456789',
    },
    createdAt: '2026-12-17T10:00:00.000Z',
  };

  /** Creates a simulated Axios error. */
  function createAxiosError(code?: string, status?: number) {
    return {
      isAxiosError: true,
      code,
      response: status !== undefined ? { status } : undefined,
    };
  }

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();

    const config: Record<string, string | number> = {
      PARTNER_WEBHOOK_URL: webhookUrl,
      PARTNER_WEBHOOK_SECRET: webhookSecret,
      PARTNER_WEBHOOK_TIMEOUT_MS: 5000,
      PARTNER_WEBHOOK_MAX_RETRIES: 2,
    };

    const configService = {
      getOrThrow: vi.fn((key: string) => config[key]),
    } as unknown as ConfigService;

    service = new PartnerNotificationService(
      { post } as unknown as HttpService,
      configService,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should deliver a notification successfully', async () => {
    post.mockReturnValue(of({ status: 200 }));

    const result = await service.sendNotification(notification);

    expect(result).toBe(true);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('should send the correct payload and HMAC signature', async () => {
    post.mockReturnValue(of({ status: 200 }));

    const payload = JSON.stringify(notification);

    const expectedSignature = createHmac('sha256', webhookSecret)
      .update(payload)
      .digest('hex');

    await service.sendNotification(notification);

    expect(post).toHaveBeenCalledWith(webhookUrl, payload, {
      timeout: 5000,
      maxRedirects: 0,
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': expectedSignature,
      },
    });
  });

  it('should succeed after the first retry', async () => {
    post
      .mockReturnValueOnce(throwError(() => createAxiosError('ECONNREFUSED')))
      .mockReturnValueOnce(of({ status: 200 }));

    const promise = service.sendNotification(notification);

    await vi.runAllTimersAsync();

    expect(await promise).toBe(true);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('should succeed after the second retry', async () => {
    post
      .mockReturnValueOnce(throwError(() => createAxiosError('ECONNREFUSED')))
      .mockReturnValueOnce(throwError(() => createAxiosError('ECONNREFUSED')))
      .mockReturnValueOnce(of({ status: 200 }));

    const promise = service.sendNotification(notification);

    await vi.runAllTimersAsync();

    expect(await promise).toBe(true);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it('should return false after exhausting retries', async () => {
    post.mockReturnValue(throwError(() => createAxiosError('ECONNREFUSED')));

    const promise = service.sendNotification(notification);

    await vi.runAllTimersAsync();

    expect(await promise).toBe(false);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it('should retry network timeouts', async () => {
    post
      .mockReturnValueOnce(throwError(() => createAxiosError('ECONNABORTED')))
      .mockReturnValueOnce(of({ status: 200 }));

    const promise = service.sendNotification(notification);

    await vi.runAllTimersAsync();

    expect(await promise).toBe(true);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it.each([408, 429, 500, 503])(
    'should retry HTTP %i errors',
    async (status) => {
      post
        .mockReturnValueOnce(
          throwError(() => createAxiosError(undefined, status)),
        )
        .mockReturnValueOnce(of({ status: 200 }));

      const promise = service.sendNotification(notification);

      await vi.runAllTimersAsync();

      expect(await promise).toBe(true);
      expect(post).toHaveBeenCalledTimes(2);
    },
  );

  it.each([400, 401, 403, 404, 409])(
    'should not retry HTTP %i errors',
    async (status) => {
      post.mockReturnValue(
        throwError(() => createAxiosError(undefined, status)),
      );

      const result = await service.sendNotification(notification);

      expect(result).toBe(false);
      expect(post).toHaveBeenCalledTimes(1);
    },
  );

  it('should not retry unknown errors', async () => {
    post.mockReturnValue(throwError(() => new Error('Unexpected error')));

    const result = await service.sendNotification(notification);

    expect(result).toBe(false);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('should reuse the same payload and signature across retries', async () => {
    post.mockReturnValue(throwError(() => createAxiosError('ECONNREFUSED')));

    const promise = service.sendNotification(notification);

    await vi.runAllTimersAsync();

    expect(await promise).toBe(false);
    expect(post).toHaveBeenCalledTimes(3);

    const firstCall = post.mock.calls[0];

    for (const call of post.mock.calls) {
      expect(call).toEqual(firstCall);
    }
  });

  it('should deliver a failed disbursement notification', async () => {
    post.mockReturnValue(of({ status: 200 }));

    const failedNotification: PartnerDisbursementNotification = {
      ...notification,
      event: 'disbursement.failed',
      data: {
        ...notification.data,
        status: 'DISBURSE_FAILED',
        utr: null,
      },
    };

    const result = await service.sendNotification(failedNotification);

    expect(result).toBe(true);

    expect(post).toHaveBeenCalledWith(
      webhookUrl,
      JSON.stringify(failedNotification),
      expect.anything(),
    );
  });

  it('should wait before retrying failed notifications', async () => {
    post.mockReturnValue(throwError(() => createAxiosError('ECONNREFUSED')));

    const promise = service.sendNotification(notification);

    expect(post).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(999);
    expect(post).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(post).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(1999);
    expect(post).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(1);
    expect(post).toHaveBeenCalledTimes(3);

    expect(await promise).toBe(false);
  });
});
