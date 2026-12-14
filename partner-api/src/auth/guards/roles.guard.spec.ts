import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { RolesGuard } from './roles.guard.js';
import { UserRole } from '../../user/enums/user-role.enum.js';

describe('RolesGuard', () => {
  let guard: RolesGuard;

  const mockReflector = {
    getAllAndOverride: vi.fn(),
  };

  /** Creates a mock execution context with a user role. */
  function createContext(role?: UserRole): ExecutionContext {
    return {
      getHandler: () => vi.fn(),
      getClass: () => class MockController {},
      switchToHttp: () => ({
        getRequest: () => ({
          user: role
            ? {
                sub: 'user-1',
                email: 'user@partnerhub.test',
                role,
              }
            : undefined,
        }),
      }),
    } as ExecutionContext;
  }

  beforeEach(async () => {
    vi.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesGuard,
        {
          provide: Reflector,
          useValue: mockReflector,
        },
      ],
    }).compile();

    guard = module.get<RolesGuard>(RolesGuard);
  });

  it('should allow access when no roles are required', () => {
    mockReflector.getAllAndOverride.mockReturnValue(undefined);

    const context = createContext(UserRole.OPS);

    expect(guard.canActivate(context)).toBe(true);
  });

  it('should allow a FINANCE user to access a finance resource', () => {
    mockReflector.getAllAndOverride.mockReturnValue([UserRole.FINANCE]);

    const context = createContext(UserRole.FINANCE);

    expect(guard.canActivate(context)).toBe(true);
  });

  it('should reject an OPS user accessing a finance resource', () => {
    mockReflector.getAllAndOverride.mockReturnValue([UserRole.FINANCE]);

    const context = createContext(UserRole.OPS);

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('should reject a request without an authenticated user', () => {
    mockReflector.getAllAndOverride.mockReturnValue([UserRole.FINANCE]);

    const context = createContext();

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('should allow either role when multiple roles are permitted', () => {
    mockReflector.getAllAndOverride.mockReturnValue([
      UserRole.OPS,
      UserRole.FINANCE,
    ]);

    expect(guard.canActivate(createContext(UserRole.OPS))).toBe(true);

    expect(guard.canActivate(createContext(UserRole.FINANCE))).toBe(true);
  });
});
