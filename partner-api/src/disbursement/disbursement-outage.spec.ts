import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { DataSource, EntityManager } from 'typeorm';
import type { AuditService } from '../audit/audit.service.js';
import type { DisbursementAdapter } from './adapters/disbursement.adapter.js';
import { BankDisbursementError } from './errors/bank-disbursement.error.js';
import { DisbursementService } from './disbursement.service.js';
import { Loan } from '../loan/entities/loan.entity.js';
import {
  Disbursement,
  DisbursementStatus,
} from './entities/disbursement.entity.js';
import type { EmiService } from '../repayment/emi/emi.service.js';

describe('DisbursementService - Bank Outage', () => {
  let service: DisbursementService;
  let loan: Loan;
  let disbursement: Disbursement;

  const findOne = vi.fn();
  const save = vi.fn();
  const update = vi.fn();
  const createLog = vi.fn();
  const initiateDisbursement = vi.fn();
  const transaction = vi.fn();

  const correlationId = 'test-correlation-id';
  const mockEmiService = {
    createSchedule: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();

    loan = Object.assign(new Loan(), {
      id: 'loan-001',
      status: 'BOOKED',
      amount: 50000000,
    });

    disbursement = Object.assign(new Disbursement(), {
      id: 'disbursement-001',
      loanId: loan.id,
      amount: loan.amount,
      status: DisbursementStatus.PENDING,
      failureReason: null,
      utr: null,
      disbursedAt: null,
    });

    findOne.mockImplementation((entity) => {
      return Promise.resolve(entity === Loan ? loan : disbursement);
    });

    const manager = {
      findOne,
      save,
    } as unknown as EntityManager;

    transaction.mockImplementation(
      (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback(manager),
    );

    const dataSource = {
      transaction,
      getRepository: vi.fn().mockReturnValue({ update }),
    } as unknown as DataSource;

    service = new DisbursementService(
      dataSource,
      { initiateDisbursement } as unknown as DisbursementAdapter,
      { createLog } as unknown as AuditService,
      mockEmiService as unknown as EmiService,
    );
  });

  it('should keep the loan pending when the bank accepts the request', async () => {
    initiateDisbursement.mockResolvedValue({
      message: 'Disbursement request received',
    });

    await service.initiateDisbursement(disbursement, correlationId);

    expect(loan.status).toBe('DISBURSEMENT_PENDING');
    expect(disbursement.status).toBe(DisbursementStatus.PENDING);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
  });

  it('should mark the loan as failed when the bank is unreachable', async () => {
    initiateDisbursement.mockRejectedValue(
      new BankDisbursementError(
        'Bank unavailable after connection attempts',
        false,
      ),
    );

    await service.initiateDisbursement(disbursement, correlationId);

    expect(loan.status).toBe('DISBURSE_FAILED');
    expect(disbursement.status).toBe(DisbursementStatus.FAILED);

    expect(disbursement.failureReason).toBe(
      'Bank unavailable after connection attempts',
    );

    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it('should create an audit log for a confirmed outage', async () => {
    initiateDisbursement.mockRejectedValue(
      new BankDisbursementError('Bank unavailable', false),
    );

    await service.initiateDisbursement(disbursement, correlationId);

    expect(createLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DISBURSEMENT_FAILED',
        entityId: loan.id,
        correlationId,
        newData: expect.objectContaining({
          loanStatus: 'DISBURSE_FAILED',
          failureReason: 'Bank unavailable',
        }),
      }),
      expect.anything(),
    );
  });

  it('should keep uncertain bank outcomes pending', async () => {
    initiateDisbursement.mockRejectedValue(
      new BankDisbursementError('Bank acknowledgement not confirmed', true),
    );

    await service.initiateDisbursement(disbursement, correlationId);

    expect(loan.status).toBe('DISBURSEMENT_PENDING');
    expect(disbursement.status).toBe(DisbursementStatus.PENDING);

    expect(update).toHaveBeenCalledWith(
      {
        id: disbursement.id,
        status: DisbursementStatus.PENDING,
      },
      {
        failureReason:
          'Bank acknowledgement not confirmed; investigation required',
      },
    );
  });

  it('should treat unknown errors as uncertain', async () => {
    initiateDisbursement.mockRejectedValue(
      new Error('Unexpected network error'),
    );

    await service.initiateDisbursement(disbursement, correlationId);

    expect(loan.status).toBe('DISBURSEMENT_PENDING');
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('should not overwrite an already successful disbursement', async () => {
    initiateDisbursement.mockImplementation(async () => {
      loan.status = 'DISBURSED';
      disbursement.status = DisbursementStatus.SUCCESS;
      disbursement.utr = 'UTR123456789';

      throw new BankDisbursementError('Bank unavailable', false);
    });

    await service.initiateDisbursement(disbursement, correlationId);

    expect(loan.status).toBe('DISBURSED');
    expect(disbursement.status).toBe(DisbursementStatus.SUCCESS);
    expect(disbursement.utr).toBe('UTR123456789');

    expect(createLog).toHaveBeenCalledTimes(1);
  });
});
