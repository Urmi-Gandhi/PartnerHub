import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { UserRole } from '../user/enums/user-role.enum.js';
import type { AuthenticatedRequest } from './interfaces/authenticated-request.interface.js';

describe('AuthController', () => {
  let controller: AuthController;

  const mockAuthService = {
    login: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should forward login credentials to AuthService', async () => {
    const input = {
      email: 'ops@partnerhub.test',
      password: 'test-password',
    };

    const response = {
      accessToken: 'mock-token',
      user: {
        id: 'user-1',
        name: 'Operations User',
        email: input.email,
        role: UserRole.OPS,
      },
    };

    mockAuthService.login.mockResolvedValue(response);

    const result = await controller.login(input);

    expect(mockAuthService.login).toHaveBeenCalledWith(input);
    expect(result).toEqual(response);
  });

  it('should return the authenticated user', () => {
    const request = {
      user: {
        sub: 'user-1',
        email: 'ops@partnerhub.test',
        role: UserRole.OPS,
      },
    } as AuthenticatedRequest;

    expect(controller.getCurrentUser(request)).toEqual(request.user);
  });
});
