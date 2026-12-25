import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  RECONCILIATION_QUEUE,
  RECONCILIATION_JOB,
  RECONCILIATION_REVIEW_QUEUE,
  RECONCILIATION_REVIEW_JOB,
} from '../queues/finance-queue.constants.js';
import type {
  ReconciliationJobData,
  ReconciliationJobResult,
  ReconciliationReviewJobData,
} from './reconciliation.interface.js';

@Injectable()
export class ReconciliationQueueService {
  private readonly logger = new Logger(ReconciliationQueueService.name);

  constructor(
    @InjectQueue(RECONCILIATION_QUEUE)
    private readonly reconciliationQueue: Queue<
      ReconciliationJobData,
      ReconciliationJobResult
    >,

    @InjectQueue(RECONCILIATION_REVIEW_QUEUE)
    private readonly reviewQueue: Queue<ReconciliationReviewJobData>,
  ) {}

  /** Queues an uploaded statement for reconciliation. */
  async enqueueReconciliation(
    batchId: string,
    filePath: string,
  ): Promise<string> {
    const jobId = `reconciliation-${batchId}`;

    const job = await this.reconciliationQueue.add(
      RECONCILIATION_JOB,
      {
        batchId,
        filePath,
      },
      {
        jobId,
      },
    );

    this.logger.log(`Reconciliation queued for batch ${batchId}`);

    return job.id ?? jobId;
  }

  /** Queues an unmatched or invalid record for manual review. */
  async enqueueReview(batchId: string, recordId: string): Promise<void> {
    await this.reviewQueue.add(
      RECONCILIATION_REVIEW_JOB,
      {
        batchId,
        recordId,
      },
      {
        jobId: `review-${recordId}`,
        removeOnComplete: false,
        removeOnFail: false,
      },
    );
  }

  /** Removes the review job after manual resolution. */
  async removeReviewJob(recordId: string): Promise<void> {
    const job = await this.reviewQueue.getJob(`review-${recordId}`);

    if (job) {
      await job.remove();
    }
  }
}
