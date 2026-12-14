import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { UserService } from '../../user/user.service.js';
import { UserRole } from '../../user/enums/user-role.enum.js';
import type { AuthenticatedRequest } from '../interfaces/authenticated-request.interface.js';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;

  const payload = {
    sub: 'user-1',
    email: 'ops@partnerhub.test',
    role: UserRole.OPS,
  };

  const mockUser = {
    id: payload.sub,
    email: payload.email,
    role: UserRole.OPS,
    isActive: true,
  };

  const mockJwtService = {
    verifyAsync: vi.fn(),
  };

  const mockUserService = {
    findById: vi.fn(),
  };

  /** Creates a mock request containing an authorization header. */
  function createContext(authorization?: string) {
    const request = {
      headers: { authorization },
    } as AuthenticatedRequest;

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as ExecutionContext;

    return { context, request };
  }

  beforeEach(async () => {
    vi.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtAuthGuard,
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
        {
          provide: UserService,
          useValue: mockUserService,
        },
      ],
    }).compile();

    guard = module.get<JwtAuthGuard>(JwtAuthGuard);
  });

  it('should reject a missing authorization header', async () => {
    const { context } = createContext();

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject an invalid authorization scheme', async () => {
    const { context } = createContext('Basic mock-token');

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject an invalid or expired token', async () => {
    mockJwtService.verifyAsync.mockRejectedValue(new Error('Invalid token'));

    const { context } = createContext('Bearer invalid-token');

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject a token belonging to a deleted user', async () => {
    mockJwtService.verifyAsync.mockResolvedValue(payload);
    mockUserService.findById.mockResolvedValue(null);

    const { context } = createContext('Bearer mock-token');

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject an inactive user', async () => {
    mockJwtService.verifyAsync.mockResolvedValue(payload);

    mockUserService.findById.mockResolvedValue({
      ...mockUser,
      isActive: false,
    });

    const { context } = createContext('Bearer mock-token');

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should attach the current database role to the request', async () => {
    mockJwtService.verifyAsync.mockResolvedValue(payload);

    mockUserService.findById.mockResolvedValue({
      ...mockUser,
      role: UserRole.FINANCE,
    });

    const { context, request } = createContext('Bearer mock-token');

    expect(await guard.canActivate(context)).toBe(true);

    expect(mockJwtService.verifyAsync).toHaveBeenCalledWith('mock-token');

    expect(mockUserService.findById).toHaveBeenCalledWith(payload.sub);

    expect(request.user).toEqual({
      sub: mockUser.id,
      email: mockUser.email,
      role: UserRole.FINANCE,
    });
  });
});
