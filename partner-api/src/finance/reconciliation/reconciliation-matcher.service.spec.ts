import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DataSource, LessThan } from 'typeorm';
import {
  Payment,
  PaymentStatus,
} from '../../repayment/entities/payment.entity.js';
import { ReconciliationRecord } from '../entities/reconciliation-record.entity.js';
import { ReconciliationMatcherService } from './reconciliation-matcher.service.js';
import {
  ReconciliationRecordStatus,
  ReconciliationMismatchReason,
} from './reconciliation.enums.js';
import type { ParsedBankStatementRow } from './reconciliation.interface.js';

describe('ReconciliationMatcherService', () => {
  let service: ReconciliationMatcherService;

  const batchId = 'batch-1';

  const row: ParsedBankStatementRow = {
    rowNumber: 2,
    utr: 'NEFT-001',
    amount: 40000,
    rawData: {
      utr: 'NEFT-001',
      amount: '400.00',
    },
  };

  const payment = {
    id: 'payment-1',
    transactionReference: 'NEFT-001',
    amount: 40000,
    status: PaymentStatus.SUCCESS,
  };

  const recordRepository = {
    existsBy: vi.fn(),
  };

  const paymentRepository = {
    findOneBy: vi.fn(),
  };

  const dataSource = {
    getRepository: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();

    recordRepository.existsBy.mockResolvedValue(false);

    paymentRepository.findOneBy.mockResolvedValue(payment);

    dataSource.getRepository.mockImplementation((entity: unknown) => {
      if (entity === ReconciliationRecord) {
        return recordRepository;
      }

      if (entity === Payment) {
        return paymentRepository;
      }

      throw new Error('Unexpected repository');
    });

    service = new ReconciliationMatcherService(
      dataSource as unknown as DataSource,
    );
  });

  it('matches a successful payment with exact UTR and amount', async () => {
    const result = await service.matchPayment(batchId, row);

    expect(result).toEqual({
      paymentId: 'payment-1',
      status: ReconciliationRecordStatus.MATCHED,
      mismatchReason: null,
    });

    expect(paymentRepository.findOneBy).toHaveBeenCalledWith({
      transactionReference: row.utr,
    });
  });

  it('rejects a duplicate UTR within the same batch', async () => {
    recordRepository.existsBy.mockResolvedValue(true);

    const result = await service.matchPayment(batchId, row);

    expect(result).toEqual({
      paymentId: null,
      status: ReconciliationRecordStatus.UNMATCHED,
      mismatchReason: ReconciliationMismatchReason.DUPLICATE_UTR,
    });

    expect(paymentRepository.findOneBy).not.toHaveBeenCalled();
  });

  it('checks only earlier rows for duplicate UTRs', async () => {
    await service.matchPayment(batchId, row);

    expect(recordRepository.existsBy).toHaveBeenCalledWith({
      batchId,
      utr: row.utr,
      rowNumber: LessThan(row.rowNumber),
    });
  });

  it('returns unmatched when payment is not found', async () => {
    paymentRepository.findOneBy.mockResolvedValue(null);

    const result = await service.matchPayment(batchId, row);

    expect(result).toEqual({
      paymentId: null,
      status: ReconciliationRecordStatus.UNMATCHED,
      mismatchReason: ReconciliationMismatchReason.PAYMENT_NOT_FOUND,
    });
  });

  it.each([PaymentStatus.FAILED, PaymentStatus.PENDING])(
    'rejects a payment with status %s',
    async (status) => {
      paymentRepository.findOneBy.mockResolvedValue({
        ...payment,
        status,
      });

      const result = await service.matchPayment(batchId, row);

      expect(result).toEqual({
        paymentId: null,
        status: ReconciliationRecordStatus.UNMATCHED,
        mismatchReason: ReconciliationMismatchReason.PAYMENT_NOT_SUCCESSFUL,
      });
    },
  );

  it('returns unmatched when the amount differs', async () => {
    paymentRepository.findOneBy.mockResolvedValue({
      ...payment,
      amount: 50000,
    });

    const result = await service.matchPayment(batchId, row);

    expect(result).toEqual({
      paymentId: null,
      status: ReconciliationRecordStatus.UNMATCHED,
      mismatchReason: ReconciliationMismatchReason.AMOUNT_MISMATCH,
    });
  });

  it('propagates database errors for queue retry', async () => {
    paymentRepository.findOneBy.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(service.matchPayment(batchId, row)).rejects.toThrow(
      'Database unavailable',
    );
  });

  it('should scope duplicate detection to the requested batch', async () => {
    const anotherBatchId = 'batch-2';

    recordRepository.existsBy.mockImplementation(
      async (criteria: { batchId: string }) => criteria.batchId === batchId,
    );

    const duplicateResult = await service.matchPayment(batchId, row);

    const newBatchResult = await service.matchPayment(anotherBatchId, row);

    expect(duplicateResult).toEqual({
      paymentId: null,
      status: ReconciliationRecordStatus.UNMATCHED,
      mismatchReason: ReconciliationMismatchReason.DUPLICATE_UTR,
    });

    expect(newBatchResult).toEqual({
      paymentId: payment.id,
      status: ReconciliationRecordStatus.MATCHED,
      mismatchReason: null,
    });

    expect(recordRepository.existsBy).toHaveBeenCalledWith({
      batchId: anotherBatchId,
      utr: row.utr,
      rowNumber: LessThan(row.rowNumber),
    });
  });

  it('should reject even a one-paise amount mismatch', async () => {
    paymentRepository.findOneBy.mockResolvedValue({
      ...payment,
      amount: row.amount + 1,
    });

    const result = await service.matchPayment(batchId, row);

    expect(result).toEqual({
      paymentId: null,
      status: ReconciliationRecordStatus.UNMATCHED,
      mismatchReason: ReconciliationMismatchReason.AMOUNT_MISMATCH,
    });
  });

  it('should prioritize unsuccessful payment status over amount mismatch', async () => {
    paymentRepository.findOneBy.mockResolvedValue({
      ...payment,
      status: PaymentStatus.FAILED,
      amount: row.amount + 100,
    });

    const result = await service.matchPayment(batchId, row);

    expect(result).toEqual({
      paymentId: null,
      status: ReconciliationRecordStatus.UNMATCHED,
      mismatchReason: ReconciliationMismatchReason.PAYMENT_NOT_SUCCESSFUL,
    });
  });

  it('should check duplicate UTR before looking up payment', async () => {
    await service.matchPayment(batchId, row);

    expect(recordRepository.existsBy.mock.invocationCallOrder[0]).toBeLessThan(
      paymentRepository.findOneBy.mock.invocationCallOrder[0],
    );
  });

  it('should propagate duplicate lookup errors without querying payments', async () => {
    recordRepository.existsBy.mockRejectedValue(
      new Error('Duplicate lookup failed'),
    );

    await expect(service.matchPayment(batchId, row)).rejects.toThrow(
      'Duplicate lookup failed',
    );

    expect(paymentRepository.findOneBy).not.toHaveBeenCalled();
  });
});
