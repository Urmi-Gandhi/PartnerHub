import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { rm } from 'node:fs/promises';
import {
  RECONCILIATION_QUEUE,
  RECONCILIATION_JOB,
} from '../queues/finance-queue.constants.js';
import { ReconciliationService } from './reconciliation.service.js';
import { ReconciliationQueueService } from './reconciliation-queue.service.js';
import type {
  ReconciliationJobData,
  ReconciliationJobResult,
} from './reconciliation.interface.js';

@Processor(RECONCILIATION_QUEUE, {
  concurrency: 1,
})
export class ReconciliationProcessor extends WorkerHost {
  private readonly logger = new Logger(ReconciliationProcessor.name);

  constructor(
    private readonly reconciliationService: ReconciliationService,
    private readonly queueService: ReconciliationQueueService,
  ) {
    super();
  }

  /** Processes an uploaded bank statement and queues review records. */
  async process(
    job: Job<ReconciliationJobData, ReconciliationJobResult>,
  ): Promise<ReconciliationJobResult> {
    if (job.name !== RECONCILIATION_JOB) {
      throw new Error(`Unsupported reconciliation job: ${job.name}`);
    }

    const { batchId, filePath } = job.data;

    this.logger.log(`Processing reconciliation batch ${batchId}`);

    const result = await this.reconciliationService.reconcileStatement(
      batchId,
      filePath,
      async (record) => {
        await this.queueService.enqueueReview(batchId, record.id);
      },
    );

    // Remove the uploaded file only after successful processing.
    try {
      await rm(filePath, { force: true });
    } catch (error) {
      this.logger.warn(
        `Failed to remove statement for batch ${batchId}: ${String(error)}`,
      );
    }

    this.logger.log(
      `Reconciliation completed for batch ${batchId}. ` +
        `Total: ${result.totalRows}, ` +
        `Matched: ${result.matchedRows}, ` +
        `Unmatched: ${result.unmatchedRows}, ` +
        `Invalid: ${result.invalidRows}`,
    );

    return result;
  }
}
