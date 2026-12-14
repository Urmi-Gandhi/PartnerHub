import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UserService } from './user.service.js';
import { User } from './entities/user.entity.js';

describe('UserService', () => {
  let service: UserService;

  const mockUserRepository = {
    findOne: vi.fn(),
    createQueryBuilder: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should find a user by ID', async () => {
    const user = {
      id: 'user-1',
      email: 'ops@partnerhub.test',
      isActive: true,
    };

    mockUserRepository.findOne.mockResolvedValue(user);

    const result = await service.findById('user-1');

    expect(mockUserRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'user-1' },
    });

    expect(result).toEqual(user);
  });

  it('should return null when the user does not exist', async () => {
    mockUserRepository.findOne.mockResolvedValue(null);

    const result = await service.findById('unknown-user');

    expect(result).toBeNull();
  });
});
