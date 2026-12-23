import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DataSource, In } from 'typeorm';
import { ReconciliationService } from './reconciliation.service.js';
import { StatementStreamService } from './statement-stream.service.js';
import { ReconciliationMatcherService } from './reconciliation-matcher.service.js';
import { ReconciliationBatch } from '../entities/reconciliation-batch.entity.js';
import { ReconciliationRecord } from '../entities/reconciliation-record.entity.js';
import {
  ReconciliationBatchStatus,
  ReconciliationRecordStatus,
  ReconciliationMismatchReason,
} from './reconciliation.enums.js';
import type { BankStatementRow } from './reconciliation.interface.js';

describe('ReconciliationService', () => {
  let service: ReconciliationService;

  const batchId = 'batch-1';

  const batch = {
    id: batchId,
    fileName: 'statement.csv',
    status: ReconciliationBatchStatus.PENDING,
  };

  const row: BankStatementRow = {
    utr: 'NEFT-001',
    amount: '400.00',
  };

  const matchedResult = {
    paymentId: 'payment-1',
    status: ReconciliationRecordStatus.MATCHED,
    mismatchReason: null,
  };

  const batchRepository = {
    create: vi.fn(),
    save: vi.fn(),
    findOneBy: vi.fn(),
    update: vi.fn(),
  };

  const recordRepository = {
    create: vi.fn(),
    save: vi.fn(),
    findOneBy: vi.fn(),
    findAndCount: vi.fn(),
  };

  const streamService = {
    processStatement: vi.fn(),
  };

  const matcherService = {
    matchPayment: vi.fn(),
  };

  const dataSource = {
    getRepository: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();

    batchRepository.create.mockImplementation((value: object) => value);

    batchRepository.save.mockResolvedValue(batch);
    batchRepository.findOneBy.mockResolvedValue(batch);
    batchRepository.update.mockResolvedValue({ affected: 1 });

    recordRepository.findOneBy.mockResolvedValue(null);

    recordRepository.create.mockImplementation((value: object) => value);

    recordRepository.save.mockImplementation(async (value: object) => ({
      id: 'record-1',
      ...value,
    }));

    matcherService.matchPayment.mockResolvedValue(matchedResult);

    dataSource.getRepository.mockImplementation((entity: unknown) => {
      if (entity === ReconciliationBatch) {
        return batchRepository;
      }

      if (entity === ReconciliationRecord) {
        return recordRepository;
      }

      throw new Error('Unexpected repository');
    });

    service = new ReconciliationService(
      dataSource as unknown as DataSource,
      streamService as unknown as StatementStreamService,
      matcherService as unknown as ReconciliationMatcherService,
    );
  });

  it('creates a pending reconciliation batch', async () => {
    const result = await service.createBatch('statement.csv');

    expect(result).toEqual(batch);

    expect(batchRepository.create).toHaveBeenCalledWith({
      fileName: 'statement.csv',
      status: ReconciliationBatchStatus.PENDING,
    });
  });

  it('retrieves an existing batch', async () => {
    expect(await service.getBatch(batchId)).toEqual(batch);
  });

  it('rejects an unknown batch', async () => {
    batchRepository.findOneBy.mockResolvedValue(null);

    await expect(service.getBatch(batchId)).rejects.toThrow(
      'Reconciliation batch not found',
    );
  });

  it('validates and persists a matched row', async () => {
    const result = await service.reconcileRow(batchId, row, 1);

    expect(matcherService.matchPayment).toHaveBeenCalledWith(batchId, {
      rowNumber: 1,
      utr: 'NEFT-001',
      amount: 40000,
      rawData: row,
    });

    expect(result).toMatchObject({
      batchId,
      rowNumber: 1,
      utr: 'NEFT-001',
      amount: 40000,
      ...matchedResult,
    });
  });

  it('persists unmatched payment results', async () => {
    matcherService.matchPayment.mockResolvedValue({
      paymentId: null,
      status: ReconciliationRecordStatus.UNMATCHED,
      mismatchReason: ReconciliationMismatchReason.PAYMENT_NOT_FOUND,
    });

    const result = await service.reconcileRow(batchId, row, 1);

    expect(result.status).toBe(ReconciliationRecordStatus.UNMATCHED);

    expect(result.mismatchReason).toBe(
      ReconciliationMismatchReason.PAYMENT_NOT_FOUND,
    );
  });

  it.each([
    { utr: '', amount: '400.00' },
    { utr: 'INVALID UTR', amount: '400.00' },
    { utr: 'A'.repeat(256), amount: '400.00' },
    { utr: 'NEFT-001', amount: 'abc' },
    { utr: 'NEFT-001', amount: '-100' },
  ])('persists invalid rows without matching', async (input) => {
    const result = await service.reconcileRow(batchId, input, 1);

    expect(result).toMatchObject({
      status: ReconciliationRecordStatus.INVALID,
      mismatchReason: ReconciliationMismatchReason.INVALID_ROW,
      amount: null,
      paymentId: null,
      rawData: input,
    });

    expect(matcherService.matchPayment).not.toHaveBeenCalled();
  });

  it('reuses an existing row during retry', async () => {
    const existing = {
      id: 'existing-record',
      ...matchedResult,
    };

    recordRepository.findOneBy.mockResolvedValue(existing);

    const result = await service.reconcileRow(batchId, row, 1);

    expect(result).toEqual(existing);
    expect(recordRepository.save).not.toHaveBeenCalled();
    expect(matcherService.matchPayment).not.toHaveBeenCalled();
  });

  it('processes a statement and queues review records', async () => {
    matcherService.matchPayment
      .mockResolvedValueOnce(matchedResult)
      .mockResolvedValueOnce({
        paymentId: null,
        status: ReconciliationRecordStatus.UNMATCHED,
        mismatchReason: ReconciliationMismatchReason.PAYMENT_NOT_FOUND,
      });

    streamService.processStatement.mockImplementation(
      async (
        _filePath: string,
        processRow: (
          input: BankStatementRow,
          rowNumber: number,
        ) => Promise<void>,
      ) => {
        await processRow(row, 1);

        await processRow({ utr: 'UNKNOWN', amount: '100.00' }, 2);

        await processRow({ utr: 'INVALID', amount: 'abc' }, 3);

        return 3;
      },
    );

    const onReviewRequired = vi.fn().mockResolvedValue(undefined);

    const result = await service.reconcileStatement(
      batchId,
      'statement.csv',
      onReviewRequired,
    );

    expect(result).toEqual({
      batchId,
      totalRows: 3,
      matchedRows: 1,
      unmatchedRows: 1,
      invalidRows: 1,
    });

    expect(onReviewRequired).toHaveBeenCalledTimes(2);

    expect(batchRepository.update).toHaveBeenLastCalledWith(
      batchId,
      expect.objectContaining({
        status: ReconciliationBatchStatus.COMPLETED,
        totalRows: 3,
        matchedRows: 1,
        unmatchedRows: 1,
        invalidRows: 1,
      }),
    );
  });

  it('does not reprocess a completed batch', async () => {
    batchRepository.findOneBy.mockResolvedValue({
      ...batch,
      status: ReconciliationBatchStatus.COMPLETED,
      totalRows: 3,
      matchedRows: 1,
      unmatchedRows: 1,
      invalidRows: 1,
    });

    const result = await service.reconcileStatement(
      batchId,
      'statement.csv',
      vi.fn().mockResolvedValue(undefined),
    );

    expect(result.totalRows).toBe(3);

    expect(streamService.processStatement).not.toHaveBeenCalled();
    expect(batchRepository.update).not.toHaveBeenCalled();
  });

  it('marks a batch failed and propagates processing errors', async () => {
    streamService.processStatement.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(
      service.reconcileStatement(
        batchId,
        'statement.csv',
        vi.fn().mockResolvedValue(undefined),
      ),
    ).rejects.toThrow('Database unavailable');

    expect(batchRepository.update).toHaveBeenLastCalledWith(
      batchId,
      expect.objectContaining({
        status: ReconciliationBatchStatus.FAILED,
        failureReason: 'Database unavailable',
      }),
    );
  });

  it('marks a batch failed when queue submission fails', async () => {
    await service.markBatchFailed(batchId, 'Queue unavailable');

    expect(batchRepository.update).toHaveBeenCalledWith(batchId, {
      status: ReconciliationBatchStatus.FAILED,
      failureReason: 'Queue unavailable',
    });
  });

  it('retrieves paginated review records', async () => {
    recordRepository.findAndCount.mockResolvedValue([
      [{ id: 'record-1' }],
      120,
    ]);

    const result = await service.getReviewRecords(batchId, 2, 50);

    expect(result).toEqual({
      records: [{ id: 'record-1' }],
      total: 120,
      page: 2,
      limit: 50,
      totalPages: 3,
    });

    expect(recordRepository.findAndCount).toHaveBeenCalledWith({
      where: {
        batchId,
        status: In([
          ReconciliationRecordStatus.UNMATCHED,
          ReconciliationRecordStatus.INVALID,
        ]),
      },
      order: { rowNumber: 'ASC' },
      skip: 50,
      take: 50,
    });
  });

  it('persists progress after every 100 rows', async () => {
    streamService.processStatement.mockImplementation(
      async (
        _filePath: string,
        processRow: (
          input: BankStatementRow,
          rowNumber: number,
        ) => Promise<void>,
      ) => {
        for (let index = 1; index <= 101; index++) {
          await processRow(row, index);
        }

        return 101;
      },
    );

    const result = await service.reconcileStatement(
      batchId,
      'statement.csv',
      vi.fn().mockResolvedValue(undefined),
    );

    expect(result.totalRows).toBe(101);

    expect(batchRepository.update).toHaveBeenCalledWith(batchId, {
      totalRows: 100,
      matchedRows: 100,
      unmatchedRows: 0,
      invalidRows: 0,
    });
  });
});
