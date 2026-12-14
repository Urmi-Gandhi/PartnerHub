import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PartnerApiKeyGuard } from './partner-api-key.guard.js';
import { Partner } from '../entities/partner.entity.js';
import { generateApiKey, hashApiKey } from '../utils/api-key.util.js';
import type { PartnerRequest } from '../interfaces/partner-request.interface.js';

describe('PartnerApiKeyGuard', () => {
  let guard: PartnerApiKeyGuard;

  const apiKey = generateApiKey();

  const mockPartner = {
    id: 'partner-1',
    name: 'Demo Lending Partner',
    isActive: true,
  };

  const mockPartnerRepository = {
    findOne: vi.fn(),
  };

  /** Creates a mock HTTP request and execution context. */
  function createContext(key?: string) {
    const request = {
      headers: {
        'x-api-key': key,
      },
    } as PartnerRequest;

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
        PartnerApiKeyGuard,
        {
          provide: getRepositoryToken(Partner),
          useValue: mockPartnerRepository,
        },
      ],
    }).compile();

    guard = module.get<PartnerApiKeyGuard>(PartnerApiKeyGuard);
  });

  it('should reject a missing API key', async () => {
    const { context } = createContext();

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );

    expect(mockPartnerRepository.findOne).not.toHaveBeenCalled();
  });

  it('should reject an incorrectly formatted API key', async () => {
    const { context } = createContext('invalid-key');

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );

    expect(mockPartnerRepository.findOne).not.toHaveBeenCalled();
  });

  it('should reject an unknown API key', async () => {
    mockPartnerRepository.findOne.mockResolvedValue(null);

    const { context } = createContext(apiKey);

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should query only active partners using the hashed key', async () => {
    mockPartnerRepository.findOne.mockResolvedValue(mockPartner);

    const { context } = createContext(apiKey);

    await guard.canActivate(context);

    expect(mockPartnerRepository.findOne).toHaveBeenCalledWith({
      where: {
        apiKeyHash: hashApiKey(apiKey),
        isActive: true,
      },
    });
  });

  it('should authenticate and attach the partner to the request', async () => {
    mockPartnerRepository.findOne.mockResolvedValue(mockPartner);

    const { context, request } = createContext(apiKey);

    expect(await guard.canActivate(context)).toBe(true);

    expect(request.partner).toEqual({
      id: mockPartner.id,
      name: mockPartner.name,
    });
  });
});
