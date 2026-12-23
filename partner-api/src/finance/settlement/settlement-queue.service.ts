import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  SETTLEMENT_QUEUE,
  SETTLEMENT_JOB,
} from '../queues/finance-queue.constants.js';
import { getSettlementDateRange } from './settlement-date.util.js';
import type {
  SettlementJobData,
  SettlementJobResult,
} from './settlement.interface.js';

@Injectable()
export class SettlementQueueService {
  private readonly logger = new Logger(SettlementQueueService.name);

  constructor(
    @InjectQueue(SETTLEMENT_QUEUE)
    private readonly settlementQueue: Queue<
      SettlementJobData,
      SettlementJobResult
    >,
  ) {}

  /** Adds a settlement calculation job to the queue. */
  async enqueueSettlement(settlementDate: string): Promise<string> {
    getSettlementDateRange(settlementDate);

    const jobId = `settlement-${settlementDate}`;

    const job = await this.settlementQueue.add(
      SETTLEMENT_JOB,
      { settlementDate },
      { jobId },
    );

    this.logger.log(`Settlement job queued for ${settlementDate}`);

    return job.id ?? jobId;
  }
}
