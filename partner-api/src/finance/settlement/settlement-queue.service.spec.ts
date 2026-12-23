import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { SettlementQueueService } from './settlement-queue.service.js';
import {
  SETTLEMENT_QUEUE,
  SETTLEMENT_JOB,
} from '../queues/finance-queue.constants.js';

describe('SettlementQueueService', () => {
  let service: SettlementQueueService;

  const add = vi.fn();

  beforeEach(async () => {
    vi.resetAllMocks();

    const module = await Test.createTestingModule({
      providers: [
        SettlementQueueService,
        {
          provide: getQueueToken(SETTLEMENT_QUEUE),
          useValue: { add },
        },
      ],
    }).compile();

    service = module.get(SettlementQueueService);
  });

  it('should enqueue settlement with a deterministic job ID', async () => {
    add.mockResolvedValue({
      id: 'settlement-2026-12-21',
    });

    expect(await service.enqueueSettlement('2026-12-21')).toBe(
      'settlement-2026-12-21',
    );

    expect(add).toHaveBeenCalledWith(
      SETTLEMENT_JOB,
      {
        settlementDate: '2026-12-21',
      },
      {
        jobId: 'settlement-2026-12-21',
      },
    );
  });

  it('should reject invalid settlement dates', async () => {
    await expect(service.enqueueSettlement('invalid-date')).rejects.toThrow(
      'Invalid settlement date.',
    );

    expect(add).not.toHaveBeenCalled();
  });

  it('should propagate queue errors', async () => {
    add.mockRejectedValue(new Error('Redis unavailable'));

    await expect(service.enqueueSettlement('2026-12-21')).rejects.toThrow(
      'Redis unavailable',
    );
  });

  it('should return the generated job ID when missing from the response', async () => {
    add.mockResolvedValue({});

    expect(await service.enqueueSettlement('2026-12-21')).toBe(
      'settlement-2026-12-21',
    );
  });
});
