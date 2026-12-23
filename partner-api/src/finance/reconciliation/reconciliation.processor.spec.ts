import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Job } from 'bullmq';
import { mkdtemp, writeFile, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ReconciliationProcessor } from './reconciliation.processor.js';
import { ReconciliationService } from './reconciliation.service.js';
import { ReconciliationQueueService } from './reconciliation-queue.service.js';
import { RECONCILIATION_JOB } from '../queues/finance-queue.constants.js';
import type { ReconciliationRecord } from '../entities/reconciliation-record.entity.js';
import type {
  ReconciliationJobData,
  ReconciliationJobResult,
} from './reconciliation.interface.js';

describe('ReconciliationProcessor', () => {
  let processor: ReconciliationProcessor;
  let directory: string;
  let filePath: string;

  const result: ReconciliationJobResult = {
    batchId: 'batch-1',
    totalRows: 3,
    matchedRows: 1,
    unmatchedRows: 1,
    invalidRows: 1,
  };

  const reconciliationService = {
    reconcileStatement: vi.fn(),
  };

  const queueService = {
    enqueueReview: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    directory = await mkdtemp(join(tmpdir(), 'partnerhub-processor-'));

    filePath = join(directory, 'statement.csv');

    await writeFile(filePath, 'utr,amount\nNEFT-001,400.00\n');

    reconciliationService.reconcileStatement.mockResolvedValue(result);

    queueService.enqueueReview.mockResolvedValue(undefined);

    processor = new ReconciliationProcessor(
      reconciliationService as unknown as ReconciliationService,
      queueService as unknown as ReconciliationQueueService,
    );
  });

  afterEach(async () => {
    await rm(directory, {
      recursive: true,
      force: true,
    });
  });

  /** Creates a mock BullMQ reconciliation job. */
  function createJob(
    name = RECONCILIATION_JOB,
  ): Job<ReconciliationJobData, ReconciliationJobResult> {
    return {
      name,
      data: {
        batchId: 'batch-1',
        filePath,
      },
    } as Job<ReconciliationJobData, ReconciliationJobResult>;
  }

  it('processes a reconciliation job successfully', async () => {
    expect(await processor.process(createJob())).toEqual(result);

    expect(reconciliationService.reconcileStatement).toHaveBeenCalledWith(
      'batch-1',
      filePath,
      expect.any(Function),
    );
  });

  it('removes the uploaded file after success', async () => {
    await processor.process(createJob());

    await expect(access(filePath)).rejects.toThrow();
  });

  it('retains the uploaded file when processing fails', async () => {
    reconciliationService.reconcileStatement.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(processor.process(createJob())).rejects.toThrow(
      'Database unavailable',
    );

    await expect(access(filePath)).resolves.toBeUndefined();
  });

  it('rejects unsupported job names', async () => {
    await expect(
      processor.process(createJob('unsupported-job')),
    ).rejects.toThrow('Unsupported reconciliation job');

    expect(reconciliationService.reconcileStatement).not.toHaveBeenCalled();
  });

  it('queues records requiring manual review', async () => {
    reconciliationService.reconcileStatement.mockImplementation(
      async (
        _batchId: string,
        _filePath: string,
        onReviewRequired: (record: ReconciliationRecord) => Promise<void>,
      ) => {
        await onReviewRequired({
          id: 'record-1',
        } as ReconciliationRecord);

        return result;
      },
    );

    await processor.process(createJob());

    expect(queueService.enqueueReview).toHaveBeenCalledWith(
      'batch-1',
      'record-1',
    );
  });
});
