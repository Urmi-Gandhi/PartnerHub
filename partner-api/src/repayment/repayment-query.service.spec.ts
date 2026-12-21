import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { NotFoundException } from '@nestjs/common';

import { RepaymentQueryService } from './repayment-query.service.js';

import { Loan } from '../loan/entities/loan.entity.js';
import { LenderType } from '../loan/entities/lender-share.entity.js';
import { Emi, EmiStatus } from './entities/emi.entity.js';
import { Collection, CollectionStatus } from './entities/collection.entity.js';
import { Payment, PaymentStatus } from './entities/payment.entity.js';
import {
  Allocation,
  AllocationComponent,
} from './entities/allocation.entity.js';
import { PaymentMethod } from './enums/payment-method.enum.js';

describe('RepaymentQueryService', () => {
  let service: RepaymentQueryService;

  const loanId = 'loan-id';

  const getRepository = vi.fn();
  const existsBy = vi.fn();
  const findEmis = vi.fn();
  const findCollections = vi.fn();
  const findPayments = vi.fn();
  const findAllocations = vi.fn();

  /** Creates an EMI fixture for query tests. */
  function createEmi(overrides: Partial<Emi> = {}): Emi {
    return Object.assign(new Emi(), {
      id: 'emi-id',
      loanId,
      installmentNumber: 1,
      dueDate: '2026-12-21',
      principalDue: 100000,
      interestDue: 10000,
      penaltyDue: 5000,
      outstandingPrincipal: 75000,
      outstandingInterest: 0,
      outstandingPenalty: 0,
      status: EmiStatus.PARTIALLY_PAID,
      ...overrides,
    });
  }

  /** Creates a collection fixture for query tests. */
  function createCollection(overrides: Partial<Collection> = {}): Collection {
    return Object.assign(new Collection(), {
      id: 'collection-id',
      emiId: 'emi-id',
      emi: createEmi(),
      paymentMethod: PaymentMethod.UPI,
      expectedAmount: 115000,
      receivedAmount: 40000,
      reference: 'COL-TEST-001',
      paymentLink: 'upi://pay?tr=COL-TEST-001',
      status: CollectionStatus.PARTIALLY_PAID,
      ...overrides,
    });
  }

  /** Creates a payment fixture for query tests. */
  function createPayment(overrides: Partial<Payment> = {}): Payment {
    return Object.assign(new Payment(), {
      id: 'payment-id',
      loanId,
      emiId: 'emi-id',
      collectionId: 'collection-id',
      emi: createEmi(),
      amount: 40000,
      paymentMethod: PaymentMethod.UPI,
      transactionReference: 'UPI-TEST-001',
      status: PaymentStatus.SUCCESS,
      failureReason: null,
      paidAt: new Date('2026-12-21T10:00:00.000Z'),
      createdAt: new Date('2026-12-21T10:00:01.000Z'),
      ...overrides,
    });
  }

  /** Creates an allocation fixture for query tests. */
  function createAllocation(overrides: Partial<Allocation> = {}): Allocation {
    return Object.assign(new Allocation(), {
      id: 'allocation-id',
      paymentId: 'payment-id',
      component: AllocationComponent.PRINCIPAL,
      lenderType: LenderType.BANK,
      amount: 20000,
      ...overrides,
    });
  }

  beforeEach(() => {
    vi.resetAllMocks();

    existsBy.mockResolvedValue(true);
    findEmis.mockResolvedValue([]);
    findCollections.mockResolvedValue([]);
    findPayments.mockResolvedValue([]);
    findAllocations.mockResolvedValue([]);

    getRepository.mockImplementation((entity: unknown) => {
      if (entity === Loan) {
        return { existsBy };
      }

      if (entity === Emi) {
        return { find: findEmis };
      }

      if (entity === Collection) {
        return { find: findCollections };
      }

      if (entity === Payment) {
        return { find: findPayments };
      }

      if (entity === Allocation) {
        return { find: findAllocations };
      }

      throw new Error('Unexpected repository');
    });

    const dataSource = {
      getRepository,
    } as unknown as DataSource;

    service = new RepaymentQueryService(dataSource);
  });

  describe('getEmis', () => {
    it('should return EMI details with calculated totals', async () => {
      findEmis.mockResolvedValue([createEmi()]);

      const result = await service.getEmis(loanId);

      expect(result).toEqual([
        {
          id: 'emi-id',
          loanId,
          installmentNumber: 1,
          dueDate: '2026-12-21',
          principalDue: 100000,
          interestDue: 10000,
          penaltyDue: 5000,
          outstandingPrincipal: 75000,
          outstandingInterest: 0,
          outstandingPenalty: 0,
          totalDue: 115000,
          totalOutstanding: 75000,
          status: EmiStatus.PARTIALLY_PAID,
        },
      ]);
    });

    it('should return zero outstanding for a fully paid EMI', async () => {
      findEmis.mockResolvedValue([
        createEmi({
          outstandingPrincipal: 0,
          outstandingInterest: 0,
          outstandingPenalty: 0,
          status: EmiStatus.PAID,
        }),
      ]);

      const result = await service.getEmis(loanId);

      expect(result[0].totalDue).toBe(115000);
      expect(result[0].totalOutstanding).toBe(0);
      expect(result[0].status).toBe(EmiStatus.PAID);
    });

    it('should include all outstanding components in total', async () => {
      findEmis.mockResolvedValue([
        createEmi({
          outstandingPrincipal: 100000,
          outstandingInterest: 10000,
          outstandingPenalty: 5000,
          status: EmiStatus.PENDING,
        }),
      ]);

      const result = await service.getEmis(loanId);

      expect(result[0].totalOutstanding).toBe(115000);
    });

    it('should return multiple EMI records', async () => {
      findEmis.mockResolvedValue([
        createEmi(),
        createEmi({
          id: 'emi-id-2',
          installmentNumber: 2,
          dueDate: '2027-01-21',
        }),
      ]);

      const result = await service.getEmis(loanId);

      expect(result).toHaveLength(2);
      expect(result[0].installmentNumber).toBe(1);
      expect(result[1].installmentNumber).toBe(2);
    });

    it('should query EMIs by loan ID and installment order', async () => {
      await service.getEmis(loanId);

      expect(existsBy).toHaveBeenCalledWith({
        id: loanId,
      });

      expect(findEmis).toHaveBeenCalledWith({
        where: { loanId },
        order: { installmentNumber: 'ASC' },
      });
    });

    it('should return empty array when no EMIs exist', async () => {
      const result = await service.getEmis(loanId);

      expect(result).toEqual([]);
    });
  });

  describe('getCollections', () => {
    it('should return UPI collection details', async () => {
      findCollections.mockResolvedValue([createCollection()]);

      const result = await service.getCollections(loanId);

      expect(result).toEqual([
        {
          id: 'collection-id',
          emiId: 'emi-id',
          installmentNumber: 1,
          paymentMethod: PaymentMethod.UPI,
          expectedAmount: 115000,
          receivedAmount: 40000,
          reference: 'COL-TEST-001',
          paymentLink: 'upi://pay?tr=COL-TEST-001',
          status: CollectionStatus.PARTIALLY_PAID,
        },
      ]);
    });

    it('should return AutoNEFT collection without payment link', async () => {
      findCollections.mockResolvedValue([
        createCollection({
          paymentMethod: PaymentMethod.AUTO_NEFT,
          paymentLink: null,
        }),
      ]);

      const result = await service.getCollections(loanId);

      expect(result[0].paymentMethod).toBe(PaymentMethod.AUTO_NEFT);

      expect(result[0].paymentLink).toBeNull();
    });

    it('should map installment number from related EMI', async () => {
      findCollections.mockResolvedValue([
        createCollection({
          emi: createEmi({
            installmentNumber: 3,
          }),
        }),
      ]);

      const result = await service.getCollections(loanId);

      expect(result[0].installmentNumber).toBe(3);
    });

    it('should query collections using EMI relation', async () => {
      await service.getCollections(loanId);

      expect(findCollections).toHaveBeenCalledWith({
        where: {
          emi: { loanId },
        },
        relations: {
          emi: true,
        },
        order: {
          emi: { installmentNumber: 'ASC' },
          createdAt: 'ASC',
        },
      });
    });

    it('should return empty array when no collections exist', async () => {
      const result = await service.getCollections(loanId);

      expect(result).toEqual([]);
    });
  });

  describe('getPayments', () => {
    it('should return successful payment details', async () => {
      findPayments.mockResolvedValue([createPayment()]);

      const result = await service.getPayments(loanId);

      expect(result).toEqual([
        {
          id: 'payment-id',
          loanId,
          emiId: 'emi-id',
          collectionId: 'collection-id',
          installmentNumber: 1,
          amount: 40000,
          paymentMethod: PaymentMethod.UPI,
          transactionReference: 'UPI-TEST-001',
          status: PaymentStatus.SUCCESS,
          failureReason: null,
          paidAt: '2026-12-21T10:00:00.000Z',
          createdAt: '2026-12-21T10:00:01.000Z',
        },
      ]);
    });

    it('should return failed payment with failure reason', async () => {
      findPayments.mockResolvedValue([
        createPayment({
          status: PaymentStatus.FAILED,
          failureReason: 'Bank payment failed',
          paidAt: null,
        }),
      ]);

      const result = await service.getPayments(loanId);

      expect(result[0].status).toBe(PaymentStatus.FAILED);
      expect(result[0].failureReason).toBe('Bank payment failed');
      expect(result[0].paidAt).toBeNull();
    });

    it('should handle payment without EMI or collection', async () => {
      const payment = Object.assign(createPayment(), {
        emiId: null,
        collectionId: null,
        emi: null,
      });

      findPayments.mockResolvedValue([payment]);

      const result = await service.getPayments(loanId);

      expect(result[0].emiId).toBeNull();
      expect(result[0].collectionId).toBeNull();
      expect(result[0].installmentNumber).toBeNull();
    });

    it('should return both successful and failed payments', async () => {
      findPayments.mockResolvedValue([
        createPayment(),
        createPayment({
          id: 'failed-payment-id',
          status: PaymentStatus.FAILED,
          failureReason: 'Bank payment failed',
          paidAt: null,
        }),
      ]);

      const result = await service.getPayments(loanId);

      expect(result).toHaveLength(2);
      expect(result[0].status).toBe(PaymentStatus.SUCCESS);
      expect(result[1].status).toBe(PaymentStatus.FAILED);
    });

    it('should query payments in descending creation order', async () => {
      await service.getPayments(loanId);

      expect(findPayments).toHaveBeenCalledWith({
        where: { loanId },
        relations: {
          emi: true,
        },
        order: {
          createdAt: 'DESC',
          id: 'DESC',
        },
      });
    });

    it('should return empty array when no payments exist', async () => {
      const result = await service.getPayments(loanId);

      expect(result).toEqual([]);
    });
  });

  describe('getAllocations', () => {
    it('should return allocation details', async () => {
      findAllocations.mockResolvedValue([createAllocation()]);

      const result = await service.getAllocations(loanId);

      expect(result.allocations).toEqual([
        {
          id: 'allocation-id',
          paymentId: 'payment-id',
          component: AllocationComponent.PRINCIPAL,
          lenderType: LenderType.BANK,
          amount: 20000,
        },
      ]);

      expect(result.summary).toEqual({
        bank: 20000,
        nbfc: 0,
        total: 20000,
      });
    });

    it('should calculate lender totals across all components', async () => {
      findAllocations.mockResolvedValue([
        createAllocation({
          id: 'allocation-1',
          component: AllocationComponent.PENALTY,
          lenderType: LenderType.BANK,
          amount: 4000,
        }),
        createAllocation({
          id: 'allocation-2',
          component: AllocationComponent.PENALTY,
          lenderType: LenderType.NBFC,
          amount: 1000,
        }),
        createAllocation({
          id: 'allocation-3',
          component: AllocationComponent.INTEREST,
          lenderType: LenderType.BANK,
          amount: 8000,
        }),
        createAllocation({
          id: 'allocation-4',
          component: AllocationComponent.INTEREST,
          lenderType: LenderType.NBFC,
          amount: 2000,
        }),
        createAllocation({
          id: 'allocation-5',
          component: AllocationComponent.PRINCIPAL,
          lenderType: LenderType.BANK,
          amount: 20000,
        }),
        createAllocation({
          id: 'allocation-6',
          component: AllocationComponent.PRINCIPAL,
          lenderType: LenderType.NBFC,
          amount: 5000,
        }),
      ]);

      const result = await service.getAllocations(loanId);

      expect(result.allocations).toHaveLength(6);

      expect(result.summary).toEqual({
        bank: 32000,
        nbfc: 8000,
        total: 40000,
      });
    });

    it('should aggregate allocations across multiple payments', async () => {
      findAllocations.mockResolvedValue([
        createAllocation({
          id: 'allocation-1',
          paymentId: 'payment-1',
          lenderType: LenderType.BANK,
          amount: 32000,
        }),
        createAllocation({
          id: 'allocation-2',
          paymentId: 'payment-1',
          lenderType: LenderType.NBFC,
          amount: 8000,
        }),
        createAllocation({
          id: 'allocation-3',
          paymentId: 'payment-2',
          lenderType: LenderType.BANK,
          amount: 48000,
        }),
        createAllocation({
          id: 'allocation-4',
          paymentId: 'payment-2',
          lenderType: LenderType.NBFC,
          amount: 12000,
        }),
      ]);

      const result = await service.getAllocations(loanId);

      expect(result.summary).toEqual({
        bank: 80000,
        nbfc: 20000,
        total: 100000,
      });
    });

    it('should use actual allocation amounts instead of recalculating percentages', async () => {
      findAllocations.mockResolvedValue([
        createAllocation({
          lenderType: LenderType.BANK,
          amount: 2,
        }),
        createAllocation({
          id: 'allocation-2',
          lenderType: LenderType.NBFC,
          amount: 1,
        }),
      ]);

      const result = await service.getAllocations(loanId);

      expect(result.summary).toEqual({
        bank: 2,
        nbfc: 1,
        total: 3,
      });
    });

    it('should query allocations using payment relation', async () => {
      await service.getAllocations(loanId);

      expect(findAllocations).toHaveBeenCalledWith({
        where: {
          payment: { loanId },
        },
        order: {
          createdAt: 'ASC',
          id: 'ASC',
        },
      });
    });

    it('should return zero totals when no allocations exist', async () => {
      const result = await service.getAllocations(loanId);

      expect(result).toEqual({
        allocations: [],
        summary: {
          bank: 0,
          nbfc: 0,
          total: 0,
        },
      });
    });
  });

  describe('loan validation', () => {
    it.each([
      'getEmis',
      'getCollections',
      'getPayments',
      'getAllocations',
    ] as const)('should reject nonexistent loan in %s', async (method) => {
      existsBy.mockResolvedValue(false);

      await expect(service[method](loanId)).rejects.toThrow(NotFoundException);

      expect(existsBy).toHaveBeenCalledWith({
        id: loanId,
      });

      expect(findEmis).not.toHaveBeenCalled();
      expect(findCollections).not.toHaveBeenCalled();
      expect(findPayments).not.toHaveBeenCalled();
      expect(findAllocations).not.toHaveBeenCalled();
    });
  });
});
