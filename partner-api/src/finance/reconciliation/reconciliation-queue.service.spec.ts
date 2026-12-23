import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Queue } from 'bullmq';
import { ReconciliationQueueService } from './reconciliation-queue.service.js';
import {
  RECONCILIATION_JOB,
  RECONCILIATION_REVIEW_JOB,
} from '../queues/finance-queue.constants.js';
import type {
  ReconciliationJobData,
  ReconciliationJobResult,
  ReconciliationReviewJobData,
} from './reconciliation.interface.js';

describe('ReconciliationQueueService', () => {
  let service: ReconciliationQueueService;

  const reconciliationQueue = {
    add: vi.fn(),
  };

  const reviewQueue = {
    add: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();

    reconciliationQueue.add.mockResolvedValue({
      id: 'reconciliation-batch-1',
    });

    reviewQueue.add.mockResolvedValue({
      id: 'review-record-1',
    });

    service = new ReconciliationQueueService(
      reconciliationQueue as unknown as Queue<
        ReconciliationJobData,
        ReconciliationJobResult
      >,
      reviewQueue as unknown as Queue<ReconciliationReviewJobData>,
    );
  });

  it('queues reconciliation with a deterministic job ID', async () => {
    const result = await service.enqueueReconciliation(
      'batch-1',
      'statement.csv',
    );

    expect(result).toBe('reconciliation-batch-1');

    expect(reconciliationQueue.add).toHaveBeenCalledWith(
      RECONCILIATION_JOB,
      {
        batchId: 'batch-1',
        filePath: 'statement.csv',
      },
      {
        jobId: 'reconciliation-batch-1',
      },
    );
  });

  it('returns the generated ID when BullMQ returns no ID', async () => {
    reconciliationQueue.add.mockResolvedValue({});

    const result = await service.enqueueReconciliation(
      'batch-1',
      'statement.csv',
    );

    expect(result).toBe('reconciliation-batch-1');
  });

  it('queues a persistent review job', async () => {
    await service.enqueueReview('batch-1', 'record-1');

    expect(reviewQueue.add).toHaveBeenCalledWith(
      RECONCILIATION_REVIEW_JOB,
      {
        batchId: 'batch-1',
        recordId: 'record-1',
      },
      {
        jobId: 'review-record-1',
        removeOnComplete: false,
        removeOnFail: false,
      },
    );
  });

  it('propagates reconciliation queue errors', async () => {
    reconciliationQueue.add.mockRejectedValue(new Error('Redis unavailable'));

    await expect(
      service.enqueueReconciliation('batch-1', 'statement.csv'),
    ).rejects.toThrow('Redis unavailable');
  });

  it('propagates review queue errors for retry', async () => {
    reviewQueue.add.mockRejectedValue(new Error('Redis unavailable'));

    await expect(service.enqueueReview('batch-1', 'record-1')).rejects.toThrow(
      'Redis unavailable',
    );
  });
});
