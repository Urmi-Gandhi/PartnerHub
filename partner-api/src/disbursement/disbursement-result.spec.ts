import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import type { AuditService } from '../audit/audit.service.js';
import type { DisbursementAdapter } from './adapters/disbursement.adapter.js';
import type { BankWebhookDto } from '../webhook/dto/bank-webhook.dto.js';
import { Loan } from '../loan/entities/loan.entity.js';
import {
  Disbursement,
  DisbursementStatus,
} from './entities/disbursement.entity.js';
import { DisbursementService } from './disbursement.service.js';
import type { EmiService } from '../repayment/emi/emi.service.js';

describe('DisbursementService - Bank Result Processing', () => {
  let service: DisbursementService;
  let manager: EntityManager;
  let loan: Loan;
  let disbursement: Disbursement;
  let payload: BankWebhookDto;

  const findOne = vi.fn();
  const save = vi.fn();
  const createLog = vi.fn();

  const correlationId = 'test-correlation-id';

  const mockEmiService = {
    createSchedule: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();

    loan = Object.assign(new Loan(), {
      id: 'loan-001',
      amount: 50000000,
      status: 'DISBURSEMENT_PENDING',
    });

    disbursement = Object.assign(new Disbursement(), {
      id: 'disbursement-001',
      loanId: loan.id,
      amount: loan.amount,
      status: DisbursementStatus.PENDING,
      utr: null,
      failureReason: null,
      disbursedAt: null,
    });

    payload = {
      id: 'event-001',
      event: 'disbursement.success',
      data: {
        loanId: loan.id,
        disbursementId: disbursement.id,
        amount: loan.amount,
        utr: 'UTR123456789',
      },
      createdAt: '2026-12-17T10:00:00.000Z',
    };

    findOne.mockResolvedValueOnce(loan).mockResolvedValueOnce(disbursement);

    manager = {
      findOne,
      save,
    } as unknown as EntityManager;

    service = new DisbursementService(
      {} as DataSource,
      {} as DisbursementAdapter,
      { createLog } as unknown as AuditService,
      mockEmiService as unknown as EmiService,
    );
  });

  it('should process a successful disbursement', async () => {
    await service.processDisbursementResult(payload, manager, correlationId);

    expect(loan.status).toBe('DISBURSED');

    expect(disbursement.status).toBe(DisbursementStatus.SUCCESS);

    expect(disbursement.utr).toBe('UTR123456789');

    expect(disbursement.disbursedAt).toEqual(new Date(payload.createdAt));

    expect(disbursement.failureReason).toBeNull();

    expect(save).toHaveBeenCalledWith(Loan, loan);

    expect(save).toHaveBeenCalledWith(Disbursement, disbursement);
  });

  it('should process a failed disbursement', async () => {
    payload.event = 'disbursement.failed';
    delete payload.data.utr;
    payload.data.status = 'FAILED';

    await service.processDisbursementResult(payload, manager, correlationId);

    expect(loan.status).toBe('DISBURSE_FAILED');

    expect(disbursement.status).toBe(DisbursementStatus.FAILED);

    expect(disbursement.failureReason).toBe(
      'Bank reported disbursement failure',
    );

    expect(disbursement.utr).toBeNull();
    expect(disbursement.disbursedAt).toBeNull();
  });

  it('should clear a previous acknowledgement failure reason', async () => {
    disbursement.failureReason = 'Bank acknowledgement not confirmed';

    await service.processDisbursementResult(payload, manager, correlationId);

    expect(disbursement.failureReason).toBeNull();
  });

  it('should create an audit log for success', async () => {
    await service.processDisbursementResult(payload, manager, correlationId);

    expect(createLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DISBURSEMENT_SUCCESS',
        entityType: 'Loan',
        entityId: loan.id,
        correlationId,
        previousData: expect.objectContaining({
          loanStatus: 'DISBURSEMENT_PENDING',
          disbursementStatus: DisbursementStatus.PENDING,
        }),
        newData: expect.objectContaining({
          loanStatus: 'DISBURSED',
          disbursementStatus: DisbursementStatus.SUCCESS,
          utr: 'UTR123456789',
        }),
      }),
      manager,
    );
  });

  it('should create an audit log for failure', async () => {
    payload.event = 'disbursement.failed';
    delete payload.data.utr;
    payload.data.status = 'FAILED';

    await service.processDisbursementResult(payload, manager, correlationId);

    expect(createLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DISBURSEMENT_FAILED',
        entityId: loan.id,
        correlationId,
      }),
      manager,
    );
  });

  it('should reject a missing loan', async () => {
    findOne.mockReset();
    findOne.mockResolvedValueOnce(null);

    await expect(
      service.processDisbursementResult(payload, manager, correlationId),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(save).not.toHaveBeenCalled();
    expect(createLog).not.toHaveBeenCalled();
  });

  it('should reject a missing disbursement', async () => {
    findOne.mockReset();

    findOne.mockResolvedValueOnce(loan).mockResolvedValueOnce(null);

    await expect(
      service.processDisbursementResult(payload, manager, correlationId),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(save).not.toHaveBeenCalled();
  });

  it('should reject a mismatched amount', async () => {
    payload.data.amount = 90000000;

    await expect(
      service.processDisbursementResult(payload, manager, correlationId),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(save).not.toHaveBeenCalled();
    expect(createLog).not.toHaveBeenCalled();
  });

  it('should reject a disbursement belonging to another loan', async () => {
    disbursement.loanId = 'another-loan';

    await expect(
      service.processDisbursementResult(payload, manager, correlationId),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(save).not.toHaveBeenCalled();
  });

  it('should skip an already successful disbursement', async () => {
    loan.status = 'DISBURSED';
    disbursement.status = DisbursementStatus.SUCCESS;
    disbursement.utr = payload.data.utr ?? null;

    await service.processDisbursementResult(payload, manager, correlationId);

    expect(save).not.toHaveBeenCalled();
    expect(createLog).not.toHaveBeenCalled();
  });

  it('should skip an already failed disbursement', async () => {
    loan.status = 'DISBURSE_FAILED';
    disbursement.status = DisbursementStatus.FAILED;

    payload.event = 'disbursement.failed';
    delete payload.data.utr;
    payload.data.status = 'FAILED';

    await service.processDisbursementResult(payload, manager, correlationId);

    expect(save).not.toHaveBeenCalled();
    expect(createLog).not.toHaveBeenCalled();
  });

  it('should reject a different UTR for an existing success', async () => {
    loan.status = 'DISBURSED';
    disbursement.status = DisbursementStatus.SUCCESS;
    disbursement.utr = 'DIFFERENT-UTR';

    await expect(
      service.processDisbursementResult(payload, manager, correlationId),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(save).not.toHaveBeenCalled();
  });

  it('should reject failure after successful disbursement', async () => {
    loan.status = 'DISBURSED';
    disbursement.status = DisbursementStatus.SUCCESS;

    payload.event = 'disbursement.failed';
    delete payload.data.utr;
    payload.data.status = 'FAILED';

    await expect(
      service.processDisbursementResult(payload, manager, correlationId),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(save).not.toHaveBeenCalled();
  });

  it('should reject success after failed disbursement', async () => {
    loan.status = 'DISBURSE_FAILED';
    disbursement.status = DisbursementStatus.FAILED;

    await expect(
      service.processDisbursementResult(payload, manager, correlationId),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(save).not.toHaveBeenCalled();
  });

  it('should reject a successful result without UTR', async () => {
    delete payload.data.utr;

    await expect(
      service.processDisbursementResult(payload, manager, correlationId),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(save).not.toHaveBeenCalled();
  });

  it('should lock loan and disbursement records', async () => {
    await service.processDisbursementResult(payload, manager, correlationId);

    expect(findOne).toHaveBeenNthCalledWith(1, Loan, {
      where: { id: loan.id },
      lock: { mode: 'pessimistic_write' },
    });

    expect(findOne).toHaveBeenNthCalledWith(2, Disbursement, {
      where: { id: disbursement.id },
      lock: { mode: 'pessimistic_write' },
    });
  });

  it('should propagate an audit logging failure', async () => {
    createLog.mockRejectedValue(new Error('Audit logging failed'));

    await expect(
      service.processDisbursementResult(payload, manager, correlationId),
    ).rejects.toThrow('Audit logging failed');
  });
});
