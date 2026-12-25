import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { ReconciliationBatch } from '../entities/reconciliation-batch.entity.js';
import { ReconciliationRecord } from '../entities/reconciliation-record.entity.js';
import { StatementStreamService } from './statement-stream.service.js';
import { ReconciliationMatcherService } from './reconciliation-matcher.service.js';
import { parseStatementAmount } from './reconciliation-amount.util.js';
import {
  ReconciliationBatchStatus,
  ReconciliationRecordStatus,
  ReconciliationMismatchReason,
  ReconciliationReviewStatus,
} from './reconciliation.enums.js';
import type {
  BankStatementRow,
  ParsedBankStatementRow,
  ReconciliationJobResult,
} from './reconciliation.interface.js';

@Injectable()
export class ReconciliationService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly statementStreamService: StatementStreamService,
    private readonly matcherService: ReconciliationMatcherService,
  ) {}

  /** Creates a pending reconciliation batch. */
  async createBatch(fileName: string): Promise<ReconciliationBatch> {
    const repository = this.dataSource.getRepository(ReconciliationBatch);

    return repository.save(
      repository.create({
        fileName,
        status: ReconciliationBatchStatus.PENDING,
      }),
    );
  }

  /** Retrieves a reconciliation batch by ID. */
  async getBatch(batchId: string): Promise<ReconciliationBatch> {
    const batch = await this.dataSource
      .getRepository(ReconciliationBatch)
      .findOneBy({ id: batchId });

    if (!batch) {
      throw new NotFoundException('Reconciliation batch not found');
    }

    return batch;
  }

  /** Validates and normalizes an individual CSV row. */
  private parseRow(
    row: BankStatementRow,
    rowNumber: number,
  ): ParsedBankStatementRow {
    const utr = row.utr.trim();

    if (!utr || utr.length > 255 || /\s/.test(utr)) {
      throw new Error('Invalid UTR');
    }

    return {
      rowNumber,
      utr,
      amount: parseStatementAmount(row.amount),
      rawData: {
        utr: row.utr,
        amount: row.amount,
      },
    };
  }

  /** Matches and persists an individual statement row. */
  async reconcileRow(
    batchId: string,
    row: BankStatementRow,
    rowNumber: number,
  ): Promise<ReconciliationRecord> {
    const repository = this.dataSource.getRepository(ReconciliationRecord);

    // Reuse persisted results when a queue job is retried.
    const existing = await repository.findOneBy({
      batchId,
      rowNumber,
    });

    if (existing) {
      return existing;
    }

    let parsedRow: ParsedBankStatementRow;

    try {
      parsedRow = this.parseRow(row, rowNumber);
    } catch {
      const utr = row.utr.trim();

      return repository.save(
        repository.create({
          batchId,
          rowNumber,
          utr: utr && utr.length <= 255 ? utr : null,
          amount: null,
          paymentId: null,
          status: ReconciliationRecordStatus.INVALID,
          mismatchReason: ReconciliationMismatchReason.INVALID_ROW,
          rawData: {
            utr: row.utr,
            amount: row.amount,
          },
        }),
      );
    }

    const match = await this.matcherService.matchPayment(batchId, parsedRow);

    return repository.save(
      repository.create({
        batchId,
        rowNumber,
        utr: parsedRow.utr,
        amount: parsedRow.amount,
        rawData: parsedRow.rawData,
        ...match,
      }),
    );
  }

  /** Streams a statement and persists its reconciliation results. */
  async reconcileStatement(
    batchId: string,
    filePath: string,
    onReviewRequired: (record: ReconciliationRecord) => Promise<void>,
  ): Promise<ReconciliationJobResult> {
    const repository = this.dataSource.getRepository(ReconciliationBatch);

    const batch = await this.getBatch(batchId);

    if (batch.status === ReconciliationBatchStatus.COMPLETED) {
      return {
        batchId,
        totalRows: batch.totalRows,
        matchedRows: batch.matchedRows,
        unmatchedRows: batch.unmatchedRows,
        invalidRows: batch.invalidRows,
      };
    }

    const result: ReconciliationJobResult = {
      batchId,
      totalRows: 0,
      matchedRows: 0,
      unmatchedRows: 0,
      invalidRows: 0,
    };

    await repository.update(batchId, {
      status: ReconciliationBatchStatus.PROCESSING,
      startedAt: new Date(),
      completedAt: null,
      failureReason: null,
    });

    try {
      await this.statementStreamService.processStatement(
        filePath,
        async (row, rowNumber) => {
          const record = await this.reconcileRow(batchId, row, rowNumber);

          result.totalRows++;

          switch (record.status) {
            case ReconciliationRecordStatus.MATCHED:
              result.matchedRows++;
              break;

            case ReconciliationRecordStatus.UNMATCHED:
              result.unmatchedRows++;
              await onReviewRequired(record);
              break;

            case ReconciliationRecordStatus.INVALID:
              result.invalidRows++;
              await onReviewRequired(record);
              break;
          }

          // Persist progress every 100 rows.
          if (result.totalRows % 100 === 0) {
            await repository.update(batchId, {
              totalRows: result.totalRows,
              matchedRows: result.matchedRows,
              unmatchedRows: result.unmatchedRows,
              invalidRows: result.invalidRows,
            });
          }
        },
      );

      await repository.update(batchId, {
        status: ReconciliationBatchStatus.COMPLETED,
        totalRows: result.totalRows,
        matchedRows: result.matchedRows,
        unmatchedRows: result.unmatchedRows,
        invalidRows: result.invalidRows,
        completedAt: new Date(),
        failureReason: null,
      });

      return result;
    } catch (error) {
      await repository.update(batchId, {
        status: ReconciliationBatchStatus.FAILED,
        totalRows: result.totalRows,
        matchedRows: result.matchedRows,
        unmatchedRows: result.unmatchedRows,
        invalidRows: result.invalidRows,
        failureReason: error instanceof Error ? error.message : String(error),
      });

      throw error;
    }
  }

  /** Marks a batch as failed when queue submission fails. */
  async markBatchFailed(batchId: string, failureReason: string): Promise<void> {
    await this.dataSource.getRepository(ReconciliationBatch).update(batchId, {
      status: ReconciliationBatchStatus.FAILED,
      failureReason,
    });
  }

  /** Retrieves paginated reconciliation records for manual review. */
  async getReviewRecords(
    batchId: string,
    page = 1,
    limit = 50,
    reviewStatus?: ReconciliationReviewStatus,
  ) {
    await this.getBatch(batchId);

    const [records, total] = await this.dataSource
      .getRepository(ReconciliationRecord)
      .findAndCount({
        where: {
          batchId,
          status: In([
            ReconciliationRecordStatus.UNMATCHED,
            ReconciliationRecordStatus.INVALID,
          ]),
          ...(reviewStatus ? { reviewStatus } : {}),
        },
        order: {
          rowNumber: 'ASC',
        },
        skip: (page - 1) * limit,
        take: limit,
      });

    return {
      records,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /** Resolves a reconciliation exception without changing payment balances. */
  async resolveRecord(
    batchId: string,
    recordId: string,
    resolutionNote: string,
    userId: string,
  ): Promise<ReconciliationRecord> {
    const note = resolutionNote.trim();

    if (note.length < 5 || note.length > 1000) {
      throw new BadRequestException(
        'Resolution note must contain 5 to 1000 characters',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const batch = await manager.findOne(ReconciliationBatch, {
        where: { id: batchId },
      });

      if (!batch) {
        throw new NotFoundException('Reconciliation batch not found');
      }

      if (batch.status !== ReconciliationBatchStatus.COMPLETED) {
        throw new ConflictException(
          'Only completed reconciliation batches can be reviewed',
        );
      }

      const record = await manager.findOne(ReconciliationRecord, {
        where: {
          id: recordId,
          batchId,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!record) {
        throw new NotFoundException('Reconciliation record not found');
      }

      if (record.status === ReconciliationRecordStatus.MATCHED) {
        throw new BadRequestException(
          'Matched records do not require resolution',
        );
      }

      if (record.reviewStatus === ReconciliationReviewStatus.RESOLVED) {
        throw new ConflictException(
          'Reconciliation record is already resolved',
        );
      }

      record.reviewStatus = ReconciliationReviewStatus.RESOLVED;

      record.resolutionNote = note;
      record.resolvedBy = userId;
      record.resolvedAt = new Date();

      return manager.save(ReconciliationRecord, record);
    });
  }
}
