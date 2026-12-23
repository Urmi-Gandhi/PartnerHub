import { Test } from '@nestjs/testing';
import type { Job } from 'bullmq';
import { SettlementProcessor } from './settlement.processor.js';
import { SettlementService } from './settlement.service.js';
import { SETTLEMENT_JOB } from '../queues/finance-queue.constants.js';
import type {
  SettlementJobData,
  SettlementJobResult,
} from './settlement.interface.js';

describe('SettlementProcessor', () => {
  let processor: SettlementProcessor;

  const generateSettlement = vi.fn();

  /** Creates a mock settlement queue job. */
  function createJob(
    name = SETTLEMENT_JOB,
  ): Job<SettlementJobData, SettlementJobResult> {
    return {
      name,
      data: {
        settlementDate: '2026-12-21',
      },
    } as Job<SettlementJobData, SettlementJobResult>;
  }

  beforeEach(async () => {
    vi.resetAllMocks();

    const module = await Test.createTestingModule({
      providers: [
        SettlementProcessor,
        {
          provide: SettlementService,
          useValue: { generateSettlement },
        },
      ],
    }).compile();

    processor = module.get(SettlementProcessor);
  });

  it('should process a settlement job', async () => {
    generateSettlement.mockResolvedValue([
      { lenderType: 'BANK' },
      { lenderType: 'NBFC' },
    ]);

    expect(await processor.process(createJob())).toEqual({
      settlementDate: '2026-12-21',
      settlementCount: 2,
    });

    expect(generateSettlement).toHaveBeenCalledWith('2026-12-21');
  });

  it('should reject unsupported job names', async () => {
    await expect(processor.process(createJob('unknown-job'))).rejects.toThrow(
      'Unsupported settlement job',
    );

    expect(generateSettlement).not.toHaveBeenCalled();
  });

  it('should propagate failures so BullMQ can retry', async () => {
    generateSettlement.mockRejectedValue(new Error('Database unavailable'));

    await expect(processor.process(createJob())).rejects.toThrow(
      'Database unavailable',
    );
  });
});
