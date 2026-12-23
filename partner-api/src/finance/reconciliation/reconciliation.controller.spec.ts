import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtemp, writeFile, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ReconciliationController } from './reconciliation.controller.js';
import { ReconciliationService } from './reconciliation.service.js';
import { ReconciliationQueueService } from './reconciliation-queue.service.js';
import { ReconciliationBatchStatus } from './reconciliation.enums.js';

describe('ReconciliationController', () => {
  let controller: ReconciliationController;
  let directory: string;
  let filePath: string;

  const batch = {
    id: 'batch-1',
    status: ReconciliationBatchStatus.PENDING,
  };

  const reconciliationService = {
    createBatch: vi.fn(),
    getBatch: vi.fn(),
    getReviewRecords: vi.fn(),
    markBatchFailed: vi.fn(),
  };

  const queueService = {
    enqueueReconciliation: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    directory = await mkdtemp(join(tmpdir(), 'partnerhub-upload-'));

    filePath = join(directory, 'statement.csv');

    await writeFile(filePath, 'utr,amount\nNEFT-001,400.00\n');

    reconciliationService.createBatch.mockResolvedValue(batch);

    reconciliationService.getBatch.mockResolvedValue(batch);

    reconciliationService.markBatchFailed.mockResolvedValue(undefined);

    queueService.enqueueReconciliation.mockResolvedValue(
      'reconciliation-batch-1',
    );

    controller = new ReconciliationController(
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

  /** Creates a mock uploaded CSV file. */
  function createFile(
    overrides: Partial<Express.Multer.File> = {},
  ): Express.Multer.File {
    return {
      originalname: 'statement.csv',
      path: filePath,
      size: 30,
      ...overrides,
    } as Express.Multer.File;
  }

  it('accepts a CSV upload and queues reconciliation', async () => {
    const result = await controller.uploadStatement(createFile());

    expect(result).toEqual({
      message: 'Bank statement queued for reconciliation',
      batchId: 'batch-1',
      jobId: 'reconciliation-batch-1',
      status: ReconciliationBatchStatus.PENDING,
    });

    expect(reconciliationService.createBatch).toHaveBeenCalledWith(
      'statement.csv',
    );

    expect(queueService.enqueueReconciliation).toHaveBeenCalledWith(
      'batch-1',
      filePath,
    );
  });

  it('rejects a missing file', async () => {
    await expect(controller.uploadStatement()).rejects.toThrow(
      'CSV file is required',
    );
  });

  it('rejects and removes an empty file', async () => {
    await expect(
      controller.uploadStatement(createFile({ size: 0 })),
    ).rejects.toThrow('CSV file must not be empty');

    await expect(access(filePath)).rejects.toThrow();
  });

  it('rejects and removes a file with a long name', async () => {
    await expect(
      controller.uploadStatement(
        createFile({
          originalname: `${'A'.repeat(256)}.csv`,
        }),
      ),
    ).rejects.toThrow('CSV file name is too long');

    await expect(access(filePath)).rejects.toThrow();
  });

  it('removes the uploaded file when batch creation fails', async () => {
    reconciliationService.createBatch.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(controller.uploadStatement(createFile())).rejects.toThrow(
      'Database unavailable',
    );

    await expect(access(filePath)).rejects.toThrow();
  });

  it('marks the batch failed when queue submission fails', async () => {
    queueService.enqueueReconciliation.mockRejectedValue(
      new Error('Redis unavailable'),
    );

    await expect(controller.uploadStatement(createFile())).rejects.toThrow(
      'Unable to queue reconciliation',
    );

    expect(reconciliationService.markBatchFailed).toHaveBeenCalledWith(
      'batch-1',
      'Failed to queue reconciliation',
    );

    await expect(access(filePath)).resolves.toBeUndefined();
  });

  it('retrieves batch status', async () => {
    expect(await controller.getBatch('batch-1')).toEqual(batch);

    expect(reconciliationService.getBatch).toHaveBeenCalledWith('batch-1');
  });

  it('retrieves paginated review records', async () => {
    const response = {
      records: [],
      total: 0,
      page: 2,
      limit: 20,
      totalPages: 0,
    };

    reconciliationService.getReviewRecords.mockResolvedValue(response);

    const result = await controller.getReviewRecords('batch-1', {
      page: 2,
      limit: 20,
    });

    expect(result).toEqual(response);

    expect(reconciliationService.getReviewRecords).toHaveBeenCalledWith(
      'batch-1',
      2,
      20,
    );
  });
});
