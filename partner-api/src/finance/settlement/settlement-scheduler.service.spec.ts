import { Test } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { SettlementSchedulerService } from './settlement-scheduler.service.js';
import { SettlementQueueService } from './settlement-queue.service.js';

describe('SettlementSchedulerService', () => {
  let service: SettlementSchedulerService;

  const enqueueSettlement = vi.fn();

  beforeEach(async () => {
    vi.resetAllMocks();

    vi.useFakeTimers();

    vi.setSystemTime(new Date('2026-12-22T01:00:00.000Z'));

    const module = await Test.createTestingModule({
      providers: [
        SettlementSchedulerService,
        {
          provide: SettlementQueueService,
          useValue: { enqueueSettlement },
        },
      ],
    }).compile();

    service = module.get(SettlementSchedulerService);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should queue settlement for the previous UTC day', async () => {
    enqueueSettlement.mockResolvedValue('settlement-2026-12-21');

    await service.scheduleNightlySettlement();

    expect(enqueueSettlement).toHaveBeenCalledWith('2026-12-21');

    expect(enqueueSettlement).toHaveBeenCalledOnce();
  });

  it('should handle and log queue failures', async () => {
    const errorSpy = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    enqueueSettlement.mockRejectedValue(new Error('Redis unavailable'));

    await expect(service.scheduleNightlySettlement()).resolves.toBeUndefined();

    expect(errorSpy).toHaveBeenCalledWith(
      'Failed to queue settlement for 2026-12-21',
      expect.any(String),
    );
  });
});
