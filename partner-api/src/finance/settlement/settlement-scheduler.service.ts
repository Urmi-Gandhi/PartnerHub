import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SettlementQueueService } from './settlement-queue.service.js';
import { getPreviousSettlementDate } from './settlement-date.util.js';

@Injectable()
export class SettlementSchedulerService {
  private readonly logger = new Logger(SettlementSchedulerService.name);

  constructor(
    private readonly settlementQueueService: SettlementQueueService,
  ) {}

  /** Queues settlement for the previous completed UTC day. */
  @Cron('0 0 1 * * *', {
    name: 'nightly-settlement',
    timeZone: 'UTC',
    waitForCompletion: true,
  })
  async scheduleNightlySettlement(): Promise<void> {
    const settlementDate = getPreviousSettlementDate();

    try {
      await this.settlementQueueService.enqueueSettlement(settlementDate);
    } catch (error) {
      this.logger.error(
        `Failed to queue settlement for ${settlementDate}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
