import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Response } from 'express';
import { CorrelationIdMiddleware } from './correlation-id.middleware.js';
import type { CorrelatedRequest } from '../interfaces/correlated-request.interface.js';

describe('CorrelationIdMiddleware', () => {
  let middleware: CorrelationIdMiddleware;

  beforeEach(() => {
    middleware = new CorrelationIdMiddleware();
  });

  it('should generate a valid correlation ID', () => {
    const request = {} as CorrelatedRequest;
    const response = {
      setHeader: vi.fn(),
    } as unknown as Response;
    const next = vi.fn();

    middleware.use(request, response, next);

    expect(request.correlationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it('should include the correlation ID in response headers', () => {
    const request = {} as CorrelatedRequest;
    const setHeader = vi.fn();

    const response = {
      setHeader,
    } as unknown as Response;

    const next = vi.fn();

    middleware.use(request, response, next);

    expect(setHeader).toHaveBeenCalledWith(
      'x-correlation-id',
      request.correlationId,
    );
  });
  it('should call next to continue request processing', () => {
    const request = {} as CorrelatedRequest;
    const response = {
      setHeader: vi.fn(),
    } as unknown as Response;
    const next = vi.fn();

    middleware.use(request, response, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('should generate a different ID for each request', () => {
    const firstRequest = {} as CorrelatedRequest;
    const secondRequest = {} as CorrelatedRequest;
    const response = {
      setHeader: vi.fn(),
    } as unknown as Response;

    middleware.use(firstRequest, response, vi.fn());
    middleware.use(secondRequest, response, vi.fn());

    expect(firstRequest.correlationId).not.toBe(secondRequest.correlationId);
  });
});
