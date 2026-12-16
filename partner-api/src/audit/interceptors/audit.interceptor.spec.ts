import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { of } from 'rxjs';
import { AuditInterceptor } from './audit.interceptor.js';
import { AuditActorType } from '../entities/audit-log.entity.js';
import type { AuditRequest } from '../interfaces/audit-request.interface.js';

describe('AuditInterceptor', () => {
  let interceptor: AuditInterceptor;

  const mockReflector = {
    get: vi.fn(),
  };

  const mockNext = {
    handle: vi.fn(),
  };

  /** Creates a mock HTTP execution context. */
  function createContext(request: Partial<AuditRequest>) {
    return {
      getHandler: vi.fn(),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    vi.resetAllMocks();

    interceptor = new AuditInterceptor(mockReflector as unknown as Reflector);

    mockReflector.get.mockReturnValue({
      action: 'CREATE_LOAN',
      entityType: 'Loan',
    });

    mockNext.handle.mockReturnValue(of({ success: true }));
  });

  it('should skip audit context when no audit metadata exists', () => {
    mockReflector.get.mockReturnValue(undefined);

    const request: Partial<AuditRequest> = {};

    interceptor.intercept(createContext(request), mockNext);

    expect(request.auditContext).toBeUndefined();
    expect(mockNext.handle).toHaveBeenCalledTimes(1);
  });

  it('should identify an authenticated partner as the actor', () => {
    const request: Partial<AuditRequest> = {
      partner: {
        id: 'partner-001',
        name: 'Demo Partner',
      },
      correlationId: 'correlation-001',
    };

    interceptor.intercept(createContext(request), mockNext);

    expect(request.auditContext).toEqual({
      action: 'CREATE_LOAN',
      entityType: 'Loan',
      actorType: AuditActorType.PARTNER,
      actorId: 'partner-001',
      correlationId: 'correlation-001',
    });
  });

  it('should identify an authenticated user as the actor', () => {
    const request: Partial<AuditRequest> = {
      user: {
        sub: 'user-001',
        email: 'ops@partnerhub.test',
        role: 'OPS' as NonNullable<AuditRequest['user']>['role'],
      },
      correlationId: 'correlation-002',
    };

    interceptor.intercept(createContext(request), mockNext);

    expect(request.auditContext).toEqual({
      action: 'CREATE_LOAN',
      entityType: 'Loan',
      actorType: AuditActorType.USER,
      actorId: 'user-001',
      correlationId: 'correlation-002',
    });
  });

  it('should identify the system when no actor is authenticated', () => {
    const request: Partial<AuditRequest> = {
      correlationId: 'correlation-003',
    };

    interceptor.intercept(createContext(request), mockNext);

    expect(request.auditContext).toEqual({
      action: 'CREATE_LOAN',
      entityType: 'Loan',
      actorType: AuditActorType.SYSTEM,
      actorId: null,
      correlationId: 'correlation-003',
    });
  });

  it('should handle a missing correlation ID', () => {
    const request: Partial<AuditRequest> = {};

    interceptor.intercept(createContext(request), mockNext);

    expect(request.auditContext?.correlationId).toBeNull();
  });

  it('should continue processing the request', () => {
    interceptor.intercept(createContext({}), mockNext);

    expect(mockNext.handle).toHaveBeenCalledTimes(1);
  });
});
