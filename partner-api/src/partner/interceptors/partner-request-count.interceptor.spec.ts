import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { PartnerRequestCountInterceptor } from './partner-request-count.interceptor.js';
import type { PartnerRequestCountService } from '../partner-request-count.service.js';
import type { PartnerRequest } from '../interfaces/partner-request.interface.js';

describe('PartnerRequestCountInterceptor', () => {
  let interceptor: PartnerRequestCountInterceptor;

  const mockCountService = {
    increment: vi.fn(),
  };

  const mockNext = {
    handle: vi.fn(),
  };

  const partner = {
    id: 'partner-001',
    name: 'Demo Partner',
  };

  /** Creates a mock HTTP execution context. */
  function createContext(request: Partial<PartnerRequest>) {
    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    vi.resetAllMocks();

    interceptor = new PartnerRequestCountInterceptor(
      mockCountService as unknown as PartnerRequestCountService,
    );

    mockCountService.increment.mockResolvedValue(1);
    mockNext.handle.mockReturnValue(of({ success: true }));
  });

  it('should increment the authenticated partner request count', async () => {
    const context = createContext({
      partner,
      correlationId: 'correlation-001',
    });

    await interceptor.intercept(context, mockNext);

    expect(mockCountService.increment).toHaveBeenCalledWith(partner.id);

    expect(mockCountService.increment).toHaveBeenCalledTimes(1);
  });

  it('should not increment the count without a partner', async () => {
    await interceptor.intercept(createContext({}), mockNext);

    expect(mockCountService.increment).not.toHaveBeenCalled();
    expect(mockNext.handle).toHaveBeenCalledTimes(1);
  });

  it('should continue processing after incrementing the count', async () => {
    const result = await interceptor.intercept(
      createContext({ partner }),
      mockNext,
    );

    expect(await firstValueFrom(result)).toEqual({
      success: true,
    });
  });

  it('should continue processing when Redis is unavailable', async () => {
    mockCountService.increment.mockRejectedValue(
      new Error('Redis unavailable'),
    );

    const result = await interceptor.intercept(
      createContext({ partner }),
      mockNext,
    );

    expect(mockNext.handle).toHaveBeenCalledTimes(1);

    expect(await firstValueFrom(result)).toEqual({
      success: true,
    });
  });
});
