import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { DisbursementAdapter } from './disbursement.adapter.js';
import { BankDisbursementError } from '../errors/bank-disbursement.error.js';

describe('DisbursementAdapter', () => {
  let adapter: DisbursementAdapter;

  const post = vi.fn();

  const request = {
    disbursementId: 'disbursement-001',
    loanId: 'loan-001',
    amount: 50000000,
  };

  const bankResponse = {
    message: 'Disbursement request received',
    data: request,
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

    const httpService = {
      post,
    } as unknown as HttpService;

    const configService = {
      getOrThrow: vi.fn().mockReturnValue(2),
    } as unknown as ConfigService;

    adapter = new DisbursementAdapter(httpService, configService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should be defined', () => {
    expect(adapter).toBeDefined();
  });

  it('should initiate disbursement successfully', async () => {
    post.mockReturnValue(of({ data: bankResponse }));

    const result = await adapter.initiateDisbursement(request);

    expect(result).toEqual(bankResponse);

    expect(post).toHaveBeenCalledWith('/disbursements', request);

    expect(post).toHaveBeenCalledTimes(1);
  });

  it('should succeed after the first retry', async () => {
    post
      .mockReturnValueOnce(throwError(() => createAxiosError('ECONNREFUSED')))
      .mockReturnValueOnce(of({ data: bankResponse }));

    const promise = adapter.initiateDisbursement(request);

    await vi.runAllTimersAsync();

    expect(await promise).toEqual(bankResponse);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('should succeed after the second retry', async () => {
    post
      .mockReturnValueOnce(throwError(() => createAxiosError('ECONNREFUSED')))
      .mockReturnValueOnce(throwError(() => createAxiosError('ECONNREFUSED')))
      .mockReturnValueOnce(of({ data: bankResponse }));

    const promise = adapter.initiateDisbursement(request);

    await vi.runAllTimersAsync();

    expect(await promise).toEqual(bankResponse);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it('should mark repeated connection failures as certain', async () => {
    post.mockReturnValue(throwError(() => createAxiosError('ECONNREFUSED')));

    const promise = adapter.initiateDisbursement(request);

    const assertion = expect(promise).rejects.toMatchObject({
      name: 'BankDisbursementError',
      outcomeUncertain: false,
      message: 'Bank unavailable after connection attempts',
    });

    await vi.runAllTimersAsync();
    await assertion;

    expect(post).toHaveBeenCalledTimes(3);
  });

  it('should treat repeated timeouts as uncertain', async () => {
    post.mockReturnValue(throwError(() => createAxiosError('ECONNABORTED')));

    const promise = adapter.initiateDisbursement(request);

    const assertion = expect(promise).rejects.toMatchObject({
      outcomeUncertain: true,
      message: 'Bank acknowledgement not confirmed',
    });

    await vi.runAllTimersAsync();
    await assertion;

    expect(post).toHaveBeenCalledTimes(3);
  });

  it('should preserve uncertainty across mixed failures', async () => {
    post
      .mockReturnValueOnce(throwError(() => createAxiosError('ECONNABORTED')))
      .mockReturnValue(throwError(() => createAxiosError('ECONNREFUSED')));

    const promise = adapter.initiateDisbursement(request);

    const assertion = expect(promise).rejects.toMatchObject({
      outcomeUncertain: true,
    });

    await vi.runAllTimersAsync();
    await assertion;

    expect(post).toHaveBeenCalledTimes(3);
  });

  it('should retry HTTP 503 errors', async () => {
    post
      .mockReturnValueOnce(throwError(() => createAxiosError(undefined, 503)))
      .mockReturnValueOnce(of({ data: bankResponse }));

    const promise = adapter.initiateDisbursement(request);

    await vi.runAllTimersAsync();

    expect(await promise).toEqual(bankResponse);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('should retry HTTP 429 errors', async () => {
    post
      .mockReturnValueOnce(throwError(() => createAxiosError(undefined, 429)))
      .mockReturnValueOnce(of({ data: bankResponse }));

    const promise = adapter.initiateDisbursement(request);

    await vi.runAllTimersAsync();

    expect(await promise).toEqual(bankResponse);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it.each([400, 401, 403, 404, 409])(
    'should not retry HTTP %i errors',
    async (status) => {
      post.mockReturnValue(
        throwError(() => createAxiosError(undefined, status)),
      );

      await expect(
        adapter.initiateDisbursement(request),
      ).rejects.toBeInstanceOf(BankDisbursementError);

      expect(post).toHaveBeenCalledTimes(1);
    },
  );

  it('should not retry unknown errors', async () => {
    post.mockReturnValue(throwError(() => new Error('Unexpected error')));

    await expect(adapter.initiateDisbursement(request)).rejects.toMatchObject({
      outcomeUncertain: true,
    });

    expect(post).toHaveBeenCalledTimes(1);
  });

  it('should reuse the same request for every retry', async () => {
    post.mockReturnValue(throwError(() => createAxiosError('ECONNREFUSED')));

    const promise = adapter.initiateDisbursement(request);

    const assertion = expect(promise).rejects.toBeInstanceOf(
      BankDisbursementError,
    );

    await vi.runAllTimersAsync();
    await assertion;

    expect(post).toHaveBeenCalledTimes(3);

    for (const call of post.mock.calls) {
      expect(call).toEqual(['/disbursements', request]);
    }
  });
});
