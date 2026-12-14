import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service.js';
import { UserService } from '../user/user.service.js';
import { UserRole } from '../user/enums/user-role.enum.js';
import { hashPassword } from '../user/utils/password.util.js';

describe('AuthService', () => {
  let service: AuthService;
  let passwordHash: string;

  const input = {
    email: 'ops@partnerhub.test',
    password: 'TestPassword123!',
  };

  const mockUser = {
    id: 'user-1',
    name: 'Operations User',
    email: input.email,
    role: UserRole.OPS,
    isActive: true,
  };

  const mockUserService = {
    findByEmailWithPassword: vi.fn(),
    findById: vi.fn(),
  };

  const mockJwtService = {
    signAsync: vi.fn(),
    verifyAsync: vi.fn(),
  };

  beforeAll(async () => {
    passwordHash = await hashPassword(input.password);
  });

  beforeEach(async () => {
    vi.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UserService,
          useValue: mockUserService,
        },
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should authenticate a valid user and return an access token', async () => {
    mockUserService.findByEmailWithPassword.mockResolvedValue({
      ...mockUser,
      passwordHash,
    });

    mockJwtService.signAsync.mockResolvedValue('mock-jwt');

    const result = await service.login(input);

    expect(mockUserService.findByEmailWithPassword).toHaveBeenCalledWith(
      input.email,
    );

    expect(mockJwtService.signAsync).toHaveBeenCalledWith({
      sub: mockUser.id,
      email: mockUser.email,
      role: UserRole.OPS,
    });

    expect(result).toEqual({
      accessToken: 'mock-jwt',
      user: {
        id: mockUser.id,
        name: mockUser.name,
        email: mockUser.email,
        role: UserRole.OPS,
      },
    });

    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('should reject an unknown user', async () => {
    mockUserService.findByEmailWithPassword.mockResolvedValue(null);

    await expect(service.login(input)).rejects.toThrow(UnauthorizedException);

    expect(mockJwtService.signAsync).not.toHaveBeenCalled();
  });

  it('should reject an inactive user', async () => {
    mockUserService.findByEmailWithPassword.mockResolvedValue({
      ...mockUser,
      passwordHash,
      isActive: false,
    });

    await expect(service.login(input)).rejects.toThrow(UnauthorizedException);

    expect(mockJwtService.signAsync).not.toHaveBeenCalled();
  });

  it('should reject an incorrect password', async () => {
    mockUserService.findByEmailWithPassword.mockResolvedValue({
      ...mockUser,
      passwordHash,
    });

    await expect(
      service.login({
        ...input,
        password: 'WrongPassword',
      }),
    ).rejects.toThrow(UnauthorizedException);

    expect(mockJwtService.signAsync).not.toHaveBeenCalled();
  });

  it('should reject passwords exceeding bcrypt byte limit', async () => {
    await expect(
      service.login({
        ...input,
        password: 'a'.repeat(73),
      }),
    ).rejects.toThrow(UnauthorizedException);

    expect(mockUserService.findByEmailWithPassword).not.toHaveBeenCalled();
  });
});
