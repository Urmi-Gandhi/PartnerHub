import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PartnerRequestCountService } from './partner-request-count.service.js';
import type { RedisService } from '../redis/redis.service.js';

describe('PartnerRequestCountService', () => {
  let service: PartnerRequestCountService;

  const mockRedisService = {
    increment: vi.fn(),
    get: vi.fn(),
  };

  const partnerId = 'partner-001';

  beforeEach(() => {
    vi.resetAllMocks();

    service = new PartnerRequestCountService(
      mockRedisService as unknown as RedisService,
    );
  });

  it('should increment the request count for a partner', async () => {
    mockRedisService.increment.mockResolvedValue(1);

    const result = await service.increment(partnerId);

    expect(mockRedisService.increment).toHaveBeenCalledWith(
      `partner:requests:${partnerId}`,
    );

    expect(result).toBe(1);
  });

  it('should return the existing request count', async () => {
    mockRedisService.get.mockResolvedValue('15');

    const result = await service.getCount(partnerId);

    expect(mockRedisService.get).toHaveBeenCalledWith(
      `partner:requests:${partnerId}`,
    );

    expect(result).toBe(15);
  });

  it('should return zero when no request count exists', async () => {
    mockRedisService.get.mockResolvedValue(null);

    const result = await service.getCount(partnerId);

    expect(result).toBe(0);
  });

  it('should use separate Redis keys for different partners', async () => {
    mockRedisService.increment.mockResolvedValue(1);

    await service.increment('partner-001');
    await service.increment('partner-002');

    expect(mockRedisService.increment).toHaveBeenNthCalledWith(
      1,
      'partner:requests:partner-001',
    );

    expect(mockRedisService.increment).toHaveBeenNthCalledWith(
      2,
      'partner:requests:partner-002',
    );
  });

  it('should propagate Redis errors to the caller', async () => {
    mockRedisService.increment.mockRejectedValue(
      new Error('Redis unavailable'),
    );

    await expect(service.increment(partnerId)).rejects.toThrow(
      'Redis unavailable',
    );
  });
});
