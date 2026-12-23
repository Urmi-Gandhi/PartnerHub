import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import {
  SETTLEMENT_QUEUE,
  SETTLEMENT_JOB,
} from '../queues/finance-queue.constants.js';
import { SettlementService } from './settlement.service.js';
import type {
  SettlementJobData,
  SettlementJobResult,
} from './settlement.interface.js';

@Processor(SETTLEMENT_QUEUE, {
  concurrency: 1,
})
export class SettlementProcessor extends WorkerHost {
  private readonly logger = new Logger(SettlementProcessor.name);

  constructor(private readonly settlementService: SettlementService) {
    super();
  }

  /** Processes a queued settlement calculation. */
  async process(
    job: Job<SettlementJobData, SettlementJobResult>,
  ): Promise<SettlementJobResult> {
    if (job.name !== SETTLEMENT_JOB) {
      throw new Error(`Unsupported settlement job: ${job.name}`);
    }

    const { settlementDate } = job.data;

    this.logger.log(`Processing settlement for ${settlementDate}`);

    const settlements =
      await this.settlementService.generateSettlement(settlementDate);

    this.logger.log(`Settlement completed for ${settlementDate}`);

    return {
      settlementDate,
      settlementCount: settlements.length,
    };
  }
}
