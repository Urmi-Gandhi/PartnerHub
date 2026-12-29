import {
  HttpException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { RedisService } from '../../redis/redis.service.js';
import { hashApiKey } from '../utils/api-key.util.js';
import { PartnerRateLimitGuard } from './partner-rate-limit.guard.js';

describe('PartnerRateLimitGuard', () => {
  let guard: PartnerRateLimitGuard;

  const apiKey = `ph_${'a'.repeat(64)}`;

  const redisService = {
    incrementWithExpiry: vi.fn(),
  };

  /** Creates a mock HTTP execution context. */
  function createContext(
    key: string | undefined = apiKey,
    authenticated = true,
  ): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {
            'x-api-key': key,
          },
          partner: authenticated
            ? {
                id: 'partner-1',
                name: 'Test Partner',
              }
            : undefined,
        }),
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(async () => {
    vi.resetAllMocks();

    const module = await Test.createTestingModule({
      providers: [
        PartnerRateLimitGuard,
        {
          provide: RedisService,
          useValue: redisService,
        },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            NODE_ENV: 'test',
            PARTNER_RATE_LIMIT_MAX: 100,
            PARTNER_RATE_LIMIT_WINDOW_SECONDS: 60,
          }),
        },
      ],
    }).compile();

    guard = module.get(PartnerRateLimitGuard);
  });

  it('should allow the first request', async () => {
    redisService.incrementWithExpiry.mockResolvedValue(1);

    await expect(guard.canActivate(createContext())).resolves.toBe(true);
  });

  it('should allow requests within the limit', async () => {
    redisService.incrementWithExpiry.mockResolvedValue(99);

    await expect(guard.canActivate(createContext())).resolves.toBe(true);
  });

  it('should allow the request at the exact limit', async () => {
    redisService.incrementWithExpiry.mockResolvedValue(100);

    await expect(guard.canActivate(createContext())).resolves.toBe(true);
  });

  it('should reject requests exceeding the limit with 429', async () => {
    redisService.incrementWithExpiry.mockResolvedValue(101);

    await expect(guard.canActivate(createContext())).rejects.toMatchObject({
      status: 429,
    });
  });

  it('should use a hashed API key and configured expiry', async () => {
    redisService.incrementWithExpiry.mockResolvedValue(1);

    await guard.canActivate(createContext());

    expect(redisService.incrementWithExpiry).toHaveBeenCalledWith(
      `partnerhub:test:rate-limit:partner:${hashApiKey(apiKey)}`,
      60,
    );
  });

  it('should maintain separate counters for different API keys', async () => {
    redisService.incrementWithExpiry.mockResolvedValue(1);

    const otherKey = `ph_${'b'.repeat(64)}`;

    await guard.canActivate(createContext(apiKey));
    await guard.canActivate(createContext(otherKey));

    expect(redisService.incrementWithExpiry).toHaveBeenNthCalledWith(
      1,
      `partnerhub:test:rate-limit:partner:${hashApiKey(apiKey)}`,
      60,
    );

    expect(redisService.incrementWithExpiry).toHaveBeenNthCalledWith(
      2,
      `partnerhub:test:rate-limit:partner:${hashApiKey(otherKey)}`,
      60,
    );
  });

  it('should reject unauthenticated requests', async () => {
    await expect(
      guard.canActivate(createContext(apiKey, false)),
    ).rejects.toThrow(UnauthorizedException);

    expect(redisService.incrementWithExpiry).not.toHaveBeenCalled();
  });

  it('should reject requests when Redis is unavailable', async () => {
    redisService.incrementWithExpiry.mockRejectedValue(
      new Error('Redis unavailable'),
    );

    await expect(guard.canActivate(createContext())).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('should return an HTTP exception when rate limited', async () => {
    redisService.incrementWithExpiry.mockResolvedValue(150);

    await expect(guard.canActivate(createContext())).rejects.toThrow(
      HttpException,
    );
  });
});
