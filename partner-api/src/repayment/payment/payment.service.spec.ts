import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EntityManager } from 'typeorm';

import { PaymentService } from './payment.service.js';
import { AllocationService } from '../allocation/allocation.service.js';
import type { AuditService } from '../../audit/audit.service.js';

import { Loan } from '../../loan/entities/loan.entity.js';
import { LenderType } from '../../loan/entities/lender-share.entity.js';
import { Emi, EmiStatus } from '../entities/emi.entity.js';
import { Collection, CollectionStatus } from '../entities/collection.entity.js';
import { Payment, PaymentStatus } from '../entities/payment.entity.js';
import {
  Allocation,
  AllocationComponent,
} from '../entities/allocation.entity.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { ConflictException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import type { BankPaymentEvent } from './payment.interface.js';
import { BusinessEventType } from '../../events/events.constants.js';

describe('PaymentService', () => {
  let service: PaymentService;
  let manager: EntityManager;

  let loan: Loan;
  let emi: Emi;
  let collection: Collection;
  let existingPayment: Payment | null;

  const correlationId = 'test-correlation-id';

  const findOne = vi.fn();
  const create = vi.fn();
  const save = vi.fn();
  const getRepository = vi.fn();
  const createLog = vi.fn();
  const find = vi.fn();
  const getExists = vi.fn();

  const queryBuilder = {
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    getExists,
  };

  /** Creates a bank payment event for testing. */
  function createPaymentEvent(
    amount = 40000,
    status: 'SUCCESS' | 'FAILED' = 'SUCCESS',
  ): BankPaymentEvent {
    return {
      id: 'test-event-id',
      event: status === 'SUCCESS' ? 'payment.received' : 'payment.failed',
      createdAt: '2026-12-21T10:00:00.000Z',
      data: {
        loanId: loan.id,
        emiId: emi.id,
        collectionId: collection.id,
        amount,
        paymentMethod: PaymentMethod.UPI,
        transactionReference: 'TEST-PAYMENT-001',
        status,
      },
    };
  }

  /** Creates an existing payment for duplicate tests. */
  function createExistingPayment(event: BankPaymentEvent): Payment {
    return Object.assign(new Payment(), {
      id: 'existing-payment-id',
      ...event.data,
      status:
        event.data.status === 'SUCCESS'
          ? PaymentStatus.SUCCESS
          : PaymentStatus.FAILED,
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();

    loan = Object.assign(new Loan(), {
      id: 'loan-id',
      partnerId: 'partner-id',
      partnerLoanRef: 'PARTNER-LOAN-001',
      status: 'DISBURSED',
    });

    emi = Object.assign(new Emi(), {
      id: 'emi-id',
      loanId: loan.id,
      outstandingPrincipal: 100000,
      outstandingInterest: 10000,
      outstandingPenalty: 5000,
      status: EmiStatus.PENDING,
    });

    collection = Object.assign(new Collection(), {
      id: 'collection-id',
      emiId: emi.id,
      paymentMethod: PaymentMethod.UPI,
      expectedAmount: 115000,
      receivedAmount: 0,
      status: CollectionStatus.PENDING,
    });

    existingPayment = null;

    findOne.mockImplementation((entity: unknown) => {
      if (entity === Loan) return Promise.resolve(loan);
      if (entity === Emi) return Promise.resolve(emi);
      if (entity === Collection) {
        return Promise.resolve(collection);
      }
      if (entity === Payment) {
        return Promise.resolve(existingPayment);
      }

      return Promise.resolve(null);
    });

    create.mockImplementation((entity: unknown, data: object) => {
      if (entity === Payment) {
        return Object.assign(new Payment(), data, {
          id: 'payment-id',
        });
      }

      if (entity === Allocation) {
        return Object.assign(new Allocation(), data);
      }

      return data;
    });

    find.mockImplementation(() => {
      const allocations = create.mock.calls
        .filter(([entity]) => entity === Allocation)
        .map(([, data]) => Object.assign(new Allocation(), data));

      return Promise.resolve(allocations);
    });

    save.mockImplementation((entity: unknown) => Promise.resolve(entity));

    getExists.mockResolvedValue(true);

    getRepository.mockReturnValue({
      createQueryBuilder: vi.fn().mockReturnValue(queryBuilder),
    });

    createLog.mockResolvedValue(undefined);

    manager = {
      findOne,
      find,
      create,
      save,
      getRepository,
    } as unknown as EntityManager;

    const auditService = {
      createLog,
    } as unknown as AuditService;

    service = new PaymentService(new AllocationService(), auditService);
  });

  describe('successful payments', () => {
    it('should process a successful partial payment', async () => {
      const event = createPaymentEvent();

      const payment = await service.processPaymentResult(
        event,
        manager,
        correlationId,
      );

      expect(payment.status).toBe(PaymentStatus.SUCCESS);
      expect(payment.amount).toBe(40000);

      expect(emi.status).toBe(EmiStatus.PARTIALLY_PAID);
      expect(collection.status).toBe(CollectionStatus.PARTIALLY_PAID);
      expect(collection.receivedAmount).toBe(40000);
      expect(loan.status).toBe('DISBURSED');

      expect(getExists).not.toHaveBeenCalled();
    });

    it('should allocate penalty before interest and principal', async () => {
      await service.processPaymentResult(
        createPaymentEvent(40000),
        manager,
        correlationId,
      );

      expect(emi.outstandingPenalty).toBe(0);
      expect(emi.outstandingInterest).toBe(0);
      expect(emi.outstandingPrincipal).toBe(75000);
    });

    it('should allocate payment only to penalty when insufficient', async () => {
      await service.processPaymentResult(
        createPaymentEvent(3000),
        manager,
        correlationId,
      );

      expect(emi.outstandingPenalty).toBe(2000);
      expect(emi.outstandingInterest).toBe(10000);
      expect(emi.outstandingPrincipal).toBe(100000);
    });

    it('should allocate remaining payment to interest before principal', async () => {
      await service.processPaymentResult(
        createPaymentEvent(8000),
        manager,
        correlationId,
      );

      expect(emi.outstandingPenalty).toBe(0);
      expect(emi.outstandingInterest).toBe(7000);
      expect(emi.outstandingPrincipal).toBe(100000);
    });

    it('should split each allocation between Bank and NBFC', async () => {
      await service.processPaymentResult(
        createPaymentEvent(40000),
        manager,
        correlationId,
      );

      const allocations = create.mock.calls
        .filter(([entity]) => entity === Allocation)
        .map(([, data]) => data);

      expect(allocations).toEqual([
        {
          paymentId: 'payment-id',
          component: AllocationComponent.PENALTY,
          lenderType: LenderType.BANK,
          amount: 4000,
        },
        {
          paymentId: 'payment-id',
          component: AllocationComponent.PENALTY,
          lenderType: LenderType.NBFC,
          amount: 1000,
        },
        {
          paymentId: 'payment-id',
          component: AllocationComponent.INTEREST,
          lenderType: LenderType.BANK,
          amount: 8000,
        },
        {
          paymentId: 'payment-id',
          component: AllocationComponent.INTEREST,
          lenderType: LenderType.NBFC,
          amount: 2000,
        },
        {
          paymentId: 'payment-id',
          component: AllocationComponent.PRINCIPAL,
          lenderType: LenderType.BANK,
          amount: 20000,
        },
        {
          paymentId: 'payment-id',
          component: AllocationComponent.PRINCIPAL,
          lenderType: LenderType.NBFC,
          amount: 5000,
        },
      ]);
    });

    it('should not create zero-amount allocations', async () => {
      await service.processPaymentResult(
        createPaymentEvent(3000),
        manager,
        correlationId,
      );

      const allocationCalls = create.mock.calls.filter(
        ([entity]) => entity === Allocation,
      );

      expect(allocationCalls).toHaveLength(2);
    });

    it('should mark EMI and collection as completed after full payment', async () => {
      await service.processPaymentResult(
        createPaymentEvent(115000),
        manager,
        correlationId,
      );

      expect(emi.outstandingPrincipal).toBe(0);
      expect(emi.outstandingInterest).toBe(0);
      expect(emi.outstandingPenalty).toBe(0);

      expect(emi.status).toBe(EmiStatus.PAID);
      expect(collection.status).toBe(CollectionStatus.COMPLETED);
      expect(collection.receivedAmount).toBe(115000);
    });

    it('should keep loan disbursed when other EMIs remain unpaid', async () => {
      getExists.mockResolvedValue(true);

      await service.processPaymentResult(
        createPaymentEvent(115000),
        manager,
        correlationId,
      );

      expect(getExists).toHaveBeenCalledOnce();
      expect(loan.status).toBe('DISBURSED');
      expect(save).not.toHaveBeenCalledWith(loan);
    });

    it('should complete loan when all EMIs are fully paid', async () => {
      getExists.mockResolvedValue(false);

      await service.processPaymentResult(
        createPaymentEvent(115000),
        manager,
        correlationId,
      );

      expect(loan.status).toBe('COMPLETED');
      expect(save).toHaveBeenCalledWith(loan);
    });

    it('should process AutoNEFT payments', async () => {
      collection.paymentMethod = PaymentMethod.AUTO_NEFT;

      const event = createPaymentEvent();
      event.data.paymentMethod = PaymentMethod.AUTO_NEFT;

      const payment = await service.processPaymentResult(
        event,
        manager,
        correlationId,
      );

      expect(payment.paymentMethod).toBe(PaymentMethod.AUTO_NEFT);
      expect(payment.status).toBe(PaymentStatus.SUCCESS);
      expect(collection.receivedAmount).toBe(40000);
    });
  });

  describe('failed payments', () => {
    it('should record failed payment without changing balances', async () => {
      const payment = await service.processPaymentResult(
        createPaymentEvent(40000, 'FAILED'),
        manager,
        correlationId,
      );

      expect(payment.status).toBe(PaymentStatus.FAILED);
      expect(payment.failureReason).toBe('Bank payment failed');
      expect(payment.paidAt).toBeNull();

      expect(emi.outstandingPenalty).toBe(5000);
      expect(emi.outstandingInterest).toBe(10000);
      expect(emi.outstandingPrincipal).toBe(100000);

      expect(emi.status).toBe(EmiStatus.PENDING);
      expect(collection.receivedAmount).toBe(0);
      expect(collection.status).toBe(CollectionStatus.PENDING);
      expect(loan.status).toBe('DISBURSED');

      expect(create).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledTimes(1);
      expect(getExists).not.toHaveBeenCalled();
    });
  });

  describe('duplicate payments', () => {
    it('should return existing payment without processing again', async () => {
      const event = createPaymentEvent();

      existingPayment = createExistingPayment(event);

      const result = await service.processPaymentResult(
        event,
        manager,
        correlationId,
      );

      expect(result).toBe(existingPayment);
      expect(create).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(createLog).not.toHaveBeenCalled();
    });

    it('should accept duplicate payment on a completed loan', async () => {
      const event = createPaymentEvent(115000);

      loan.status = 'COMPLETED';
      emi.status = EmiStatus.PAID;
      emi.outstandingPrincipal = 0;
      emi.outstandingInterest = 0;
      emi.outstandingPenalty = 0;
      collection.status = CollectionStatus.COMPLETED;
      collection.receivedAmount = 115000;

      existingPayment = createExistingPayment(event);

      const result = await service.processPaymentResult(
        event,
        manager,
        correlationId,
      );

      expect(result).toBe(existingPayment);
      expect(create).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(createLog).not.toHaveBeenCalled();
    });

    it('should reject duplicate reference with different amount', async () => {
      existingPayment = createExistingPayment(createPaymentEvent(40000));

      await expect(
        service.processPaymentResult(
          createPaymentEvent(50000),
          manager,
          correlationId,
        ),
      ).rejects.toThrow(
        'Payment reference already exists with different details',
      );

      expect(save).not.toHaveBeenCalled();
    });
  });

  describe('payment database conflicts', () => {
    it('should convert duplicate transaction reference errors to ConflictException', async () => {
      const error = new QueryFailedError(
        'INSERT INTO payments',
        [],
        Object.assign(new Error('Duplicate transaction reference'), {
          code: '23505',
          constraint: 'UQ_payments_transaction_reference',
        }),
      );

      save.mockRejectedValueOnce(error);

      await expect(
        service.processPaymentResult(
          createPaymentEvent(),
          manager,
          correlationId,
        ),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(create).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledTimes(1);
      expect(createLog).not.toHaveBeenCalled();

      expect(emi.outstandingPenalty).toBe(5000);
      expect(emi.outstandingInterest).toBe(10000);
      expect(emi.outstandingPrincipal).toBe(100000);
      expect(emi.status).toBe(EmiStatus.PENDING);

      expect(collection.receivedAmount).toBe(0);
      expect(collection.status).toBe(CollectionStatus.PENDING);
      expect(loan.status).toBe('DISBURSED');
    });

    it('should propagate unique constraint errors for unrelated indexes', async () => {
      const error = new QueryFailedError(
        'INSERT INTO payments',
        [],
        Object.assign(new Error('Unrelated unique constraint violation'), {
          code: '23505',
          constraint: 'UQ_unrelated_constraint',
        }),
      );

      save.mockRejectedValueOnce(error);

      await expect(
        service.processPaymentResult(
          createPaymentEvent(),
          manager,
          correlationId,
        ),
      ).rejects.toBe(error);

      expect(create).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledTimes(1);
      expect(createLog).not.toHaveBeenCalled();

      expect(collection.receivedAmount).toBe(0);
      expect(emi.outstandingPrincipal).toBe(100000);
    });

    it('should propagate other database errors without allocating payment', async () => {
      const error = new Error('Database connection failed');

      save.mockRejectedValueOnce(error);

      await expect(
        service.processPaymentResult(
          createPaymentEvent(),
          manager,
          correlationId,
        ),
      ).rejects.toBe(error);

      expect(create).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledTimes(1);
      expect(createLog).not.toHaveBeenCalled();

      expect(emi.outstandingPenalty).toBe(5000);
      expect(emi.outstandingInterest).toBe(10000);
      expect(emi.outstandingPrincipal).toBe(100000);
      expect(collection.receivedAmount).toBe(0);
    });
  });

  describe('payment validation', () => {
    it.each([0, -100, 10.5, Number.MAX_SAFE_INTEGER + 1])(
      'should reject invalid payment amount %s',
      async (amount) => {
        await expect(
          service.processPaymentResult(
            createPaymentEvent(amount),
            manager,
            correlationId,
          ),
        ).rejects.toThrow('Invalid payment amount');

        expect(save).not.toHaveBeenCalled();
      },
    );

    it('should reject payment exceeding EMI outstanding amount', async () => {
      await expect(
        service.processPaymentResult(
          createPaymentEvent(120000),
          manager,
          correlationId,
        ),
      ).rejects.toThrow('Payment exceeds EMI outstanding amount');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject payment exceeding remaining collection amount', async () => {
      collection.receivedAmount = 100000;

      await expect(
        service.processPaymentResult(
          createPaymentEvent(20000),
          manager,
          correlationId,
        ),
      ).rejects.toThrow('Payment exceeds remaining collection amount');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject payment method mismatch', async () => {
      const event = createPaymentEvent();
      event.data.paymentMethod = PaymentMethod.AUTO_NEFT;

      await expect(
        service.processPaymentResult(event, manager, correlationId),
      ).rejects.toThrow('Payment method does not match collection');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject new successful payment on completed loan', async () => {
      loan.status = 'COMPLETED';

      await expect(
        service.processPaymentResult(
          createPaymentEvent(),
          manager,
          correlationId,
        ),
      ).rejects.toThrow('Loan is already completed');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject payment on an already paid EMI', async () => {
      emi.status = EmiStatus.PAID;

      await expect(
        service.processPaymentResult(
          createPaymentEvent(),
          manager,
          correlationId,
        ),
      ).rejects.toThrow('EMI is already paid');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject payment on an inactive collection', async () => {
      collection.status = CollectionStatus.COMPLETED;

      await expect(
        service.processPaymentResult(
          createPaymentEvent(),
          manager,
          correlationId,
        ),
      ).rejects.toThrow('Collection is not active');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject mismatched payment event and status', async () => {
      const event = createPaymentEvent();
      event.data.status = 'FAILED';

      await expect(
        service.processPaymentResult(event, manager, correlationId),
      ).rejects.toThrow('Payment event and status do not match');

      expect(save).not.toHaveBeenCalled();
    });
  });

  describe('payment allocation events', () => {
    it('should capture PaymentAllocated with all lender allocations', async () => {
      const event = createPaymentEvent(40000);

      const onAllocated = vi.fn();

      await service.processPaymentResult(
        event,
        manager,
        correlationId,
        onAllocated,
      );

      expect(find).toHaveBeenCalledWith(Allocation, {
        where: {
          paymentId: 'payment-id',
        },
      });

      expect(onAllocated).toHaveBeenCalledExactlyOnceWith({
        id: 'payment-allocated-payment-id',
        type: BusinessEventType.PAYMENT_ALLOCATED,
        version: 1,
        partnerId: loan.partnerId,
        occurredAt: event.createdAt,
        correlationId,
        data: {
          loanId: loan.id,
          partnerLoanRef: loan.partnerLoanRef,
          paymentId: 'payment-id',
          emiId: emi.id,
          transactionReference: event.data.transactionReference,
          amount: 40000,
          allocations: [
            {
              component: AllocationComponent.PENALTY,
              lenderType: LenderType.BANK,
              amount: 4000,
            },
            {
              component: AllocationComponent.PENALTY,
              lenderType: LenderType.NBFC,
              amount: 1000,
            },
            {
              component: AllocationComponent.INTEREST,
              lenderType: LenderType.BANK,
              amount: 8000,
            },
            {
              component: AllocationComponent.INTEREST,
              lenderType: LenderType.NBFC,
              amount: 2000,
            },
            {
              component: AllocationComponent.PRINCIPAL,
              lenderType: LenderType.BANK,
              amount: 20000,
            },
            {
              component: AllocationComponent.PRINCIPAL,
              lenderType: LenderType.NBFC,
              amount: 5000,
            },
          ],
        },
      });
    });

    it('should not capture an event for failed payments', async () => {
      const onAllocated = vi.fn();

      await service.processPaymentResult(
        createPaymentEvent(40000, 'FAILED'),
        manager,
        correlationId,
        onAllocated,
      );

      expect(onAllocated).not.toHaveBeenCalled();

      expect(find).not.toHaveBeenCalled();
    });

    it('should not capture an event for duplicate payments', async () => {
      const event = createPaymentEvent();

      existingPayment = createExistingPayment(event);

      const onAllocated = vi.fn();

      await service.processPaymentResult(
        event,
        manager,
        correlationId,
        onAllocated,
      );

      expect(onAllocated).not.toHaveBeenCalled();

      expect(find).not.toHaveBeenCalled();
    });

    it('should not capture an event when payment persistence fails', async () => {
      const onAllocated = vi.fn();

      save.mockRejectedValueOnce(new Error('Database connection failed'));

      await expect(
        service.processPaymentResult(
          createPaymentEvent(),
          manager,
          correlationId,
          onAllocated,
        ),
      ).rejects.toThrow('Database connection failed');

      expect(onAllocated).not.toHaveBeenCalled();

      expect(find).not.toHaveBeenCalled();
    });
  });

  describe('audit logging', () => {
    it('should create audit log for successful payment', async () => {
      await service.processPaymentResult(
        createPaymentEvent(),
        manager,
        correlationId,
      );

      expect(createLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PAYMENT_RECEIVED',
          entityType: 'Payment',
          entityId: 'payment-id',
          correlationId,
          previousData: expect.objectContaining({
            outstandingPenalty: 5000,
            outstandingInterest: 10000,
            outstandingPrincipal: 100000,
            receivedAmount: 0,
          }),
          newData: expect.objectContaining({
            outstandingPenalty: 0,
            outstandingInterest: 0,
            outstandingPrincipal: 75000,
            receivedAmount: 40000,
            paymentStatus: PaymentStatus.SUCCESS,
          }),
        }),
        manager,
      );
    });

    it('should create audit log for failed payment', async () => {
      await service.processPaymentResult(
        createPaymentEvent(40000, 'FAILED'),
        manager,
        correlationId,
      );

      expect(createLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PAYMENT_FAILED',
          entityType: 'Payment',
          entityId: 'payment-id',
          correlationId,
          newData: expect.objectContaining({
            paymentStatus: PaymentStatus.FAILED,
            receivedAmount: 0,
          }),
        }),
        manager,
      );
    });

    it('should create loan completion audit log', async () => {
      getExists.mockResolvedValue(false);

      await service.processPaymentResult(
        createPaymentEvent(115000),
        manager,
        correlationId,
      );

      expect(createLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOAN_COMPLETED',
          entityType: 'Loan',
          entityId: loan.id,
          correlationId,
          previousData: {
            status: 'DISBURSED',
          },
          newData: {
            status: 'COMPLETED',
          },
        }),
        manager,
      );

      expect(createLog).toHaveBeenCalledTimes(2);
    });
  });
});
