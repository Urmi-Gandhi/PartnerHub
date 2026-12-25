import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtemp, writeFile, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ReconciliationController } from './reconciliation.controller.js';
import { ReconciliationService } from './reconciliation.service.js';
import { ReconciliationQueueService } from './reconciliation-queue.service.js';
import {
  ReconciliationBatchStatus,
  ReconciliationReviewStatus,
} from './reconciliation.enums.js';

import type { AuthenticatedRequest } from '../../auth/interfaces/authenticated-request.interface.js';
import { UserRole } from '../../user/enums/user-role.enum.js';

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
    resolveRecord: vi.fn(),
  };

  const queueService = {
    enqueueReconciliation: vi.fn(),
    removeReviewJob: vi.fn(),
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

    queueService.removeReviewJob.mockResolvedValue(undefined);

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
      undefined,
    );
  });

  describe('record resolution', () => {
    const request = {
      user: {
        sub: 'finance-user-1',
        email: 'finance@example.com',
        role: UserRole.FINANCE,
      },
    } as AuthenticatedRequest;

    const input = {
      resolutionNote: 'Duplicate statement entry verified.',
    };

    const resolvedRecord = {
      id: 'record-1',
      batchId: 'batch-1',
      reviewStatus: ReconciliationReviewStatus.RESOLVED,
      resolutionNote: input.resolutionNote,
      resolvedBy: request.user.sub,
    };

    beforeEach(() => {
      reconciliationService.resolveRecord.mockResolvedValue({
        ...resolvedRecord,
      });
    });

    it('resolves a record using the authenticated user ID', async () => {
      const result = await controller.resolveRecord(
        'batch-1',
        'record-1',
        input,
        request,
      );

      expect(result).toEqual({
        message: 'Reconciliation record resolved successfully',
        record: resolvedRecord,
      });

      expect(
        reconciliationService.resolveRecord,
      ).toHaveBeenCalledExactlyOnceWith(
        'batch-1',
        'record-1',
        input.resolutionNote,
        request.user.sub,
      );

      expect(queueService.removeReviewJob).toHaveBeenCalledExactlyOnceWith(
        'record-1',
      );
    });

    it('preserves successful resolution when queue cleanup fails', async () => {
      queueService.removeReviewJob.mockRejectedValue(
        new Error('Redis unavailable'),
      );

      const result = await controller.resolveRecord(
        'batch-1',
        'record-1',
        input,
        request,
      );

      expect(result.record).toEqual(resolvedRecord);
    });

    it('does not remove the review job when resolution fails', async () => {
      reconciliationService.resolveRecord.mockRejectedValue(
        new Error('Record already resolved'),
      );

      await expect(
        controller.resolveRecord('batch-1', 'record-1', input, request),
      ).rejects.toThrow('Record already resolved');

      expect(queueService.removeReviewJob).not.toHaveBeenCalled();
    });

    it('forwards the review status filter', async () => {
      await controller.getReviewRecords('batch-1', {
        page: 1,
        limit: 20,
        reviewStatus: ReconciliationReviewStatus.RESOLVED,
      });

      expect(
        reconciliationService.getReviewRecords,
      ).toHaveBeenCalledExactlyOnceWith(
        'batch-1',
        1,
        20,
        ReconciliationReviewStatus.RESOLVED,
      );
    });
  });
});
