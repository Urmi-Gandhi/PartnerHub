import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';

import { CollectionService } from './collection.service.js';
import type { CollectionAdapter } from '../adapters/collection.adapter.js';
import type { AuditService } from '../../audit/audit.service.js';
import { AuditActorType } from '../../audit/entities/audit-log.entity.js';

import { Emi, EmiStatus } from '../entities/emi.entity.js';
import { Collection, CollectionStatus } from '../entities/collection.entity.js';
import { Loan } from '../../loan/entities/loan.entity.js';
import { Partner } from '../../partner/entities/partner.entity.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';

describe('CollectionService', () => {
  let service: CollectionService;
  let manager: EntityManager;

  let emi: Emi | null;
  let loan: Loan | null;
  let partner: Partner | null;
  let existingCollection: Collection | null;

  const asOfDate = new Date('2026-12-21T10:00:00.000Z');
  const paymentLink = 'upi://pay?pa=partnerhub@mock&am=1150';

  const findOne = vi.fn();
  const create = vi.fn();
  const save = vi.fn();
  const transaction = vi.fn();
  const getRepository = vi.fn();
  const repositoryFindOne = vi.fn();

  const createUpiCollection = vi.fn();
  const createLog = vi.fn();

  /** Creates an existing collection for reuse tests. */
  function createExistingCollection(
    overrides: Partial<Collection> = {},
  ): Collection {
    return Object.assign(new Collection(), {
      id: 'collection-id',
      emiId: 'emi-id',
      paymentMethod: PaymentMethod.UPI,
      expectedAmount: 115000,
      receivedAmount: 0,
      reference: 'COL-TEST-001',
      paymentLink: null,
      status: CollectionStatus.PENDING,
      ...overrides,
    });
  }

  beforeEach(() => {
    vi.resetAllMocks();

    emi = Object.assign(new Emi(), {
      id: 'emi-id',
      loanId: 'loan-id',
      dueDate: '2026-12-21',
      outstandingPrincipal: 100000,
      outstandingInterest: 10000,
      outstandingPenalty: 5000,
      status: EmiStatus.PENDING,
    });

    loan = Object.assign(new Loan(), {
      id: 'loan-id',
      partnerId: 'partner-id',
      status: 'DISBURSED',
    });

    partner = Object.assign(new Partner(), {
      id: 'partner-id',
      supportsUpi: true,
    });

    existingCollection = null;

    findOne.mockImplementation((entity: unknown) => {
      if (entity === Emi) {
        return Promise.resolve(emi);
      }

      if (entity === Loan) {
        return Promise.resolve(loan);
      }

      if (entity === Partner) {
        return Promise.resolve(partner);
      }

      if (entity === Collection) {
        return Promise.resolve(existingCollection);
      }

      return Promise.resolve(null);
    });

    create.mockImplementation((entity: unknown, data: object) => {
      if (entity === Collection) {
        return Object.assign(new Collection(), data, {
          id: 'collection-id',
        });
      }

      return data;
    });

    // Supports both save(collection) and
    // save(Collection, collection).
    save.mockImplementation((entityOrTarget: unknown, entity?: Collection) => {
      const record = entity ?? entityOrTarget;

      if (record instanceof Collection) {
        existingCollection = record;
      }

      return Promise.resolve(record);
    });

    manager = {
      findOne,
      create,
      save,
    } as unknown as EntityManager;

    transaction.mockImplementation(
      async (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback(manager),
    );

    repositoryFindOne.mockImplementation(() => Promise.resolve(emi));

    getRepository.mockReturnValue({
      findOne: repositoryFindOne,
    });

    createUpiCollection.mockImplementation(
      (request: { collectionId: string; reference: string }) =>
        Promise.resolve({
          message: 'UPI collection created',
          data: {
            collectionId: request.collectionId,
            reference: request.reference,
            paymentLink,
          },
        }),
    );

    createLog.mockResolvedValue(undefined);

    const dataSource = {
      transaction,
      getRepository,
    } as unknown as DataSource;

    const collectionAdapter = {
      createUpiCollection,
    } as unknown as CollectionAdapter;

    const auditService = {
      createLog,
    } as unknown as AuditService;

    service = new CollectionService(
      dataSource,
      collectionAdapter,
      auditService,
    );
  });

  describe('collection creation', () => {
    it('should create a UPI collection for a due EMI', async () => {
      const result = await service.createCollection('emi-id', asOfDate);

      expect(result).toEqual({
        id: 'collection-id',
        emiId: 'emi-id',
        paymentMethod: PaymentMethod.UPI,
        expectedAmount: 115000,
        receivedAmount: 0,
        reference: expect.stringMatching(/^COL-/),
        paymentLink,
        status: CollectionStatus.PENDING,
      });

      expect(createUpiCollection).toHaveBeenCalledWith({
        collectionId: result.id,
        emiId: 'emi-id',
        loanId: 'loan-id',
        amount: 115000,
        reference: result.reference,
      });

      expect(transaction).toHaveBeenCalledTimes(2);
      expect(save).toHaveBeenCalledTimes(2);
    });

    it('should create AutoNEFT collection when UPI is unsupported', async () => {
      partner!.supportsUpi = false;

      const result = await service.createCollection('emi-id', asOfDate);

      expect(result.paymentMethod).toBe(PaymentMethod.AUTO_NEFT);
      expect(result.expectedAmount).toBe(115000);
      expect(result.paymentLink).toBeNull();
      expect(result.status).toBe(CollectionStatus.PENDING);

      expect(createUpiCollection).not.toHaveBeenCalled();
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledTimes(1);
    });

    it('should use remaining outstanding amount for partially paid EMI', async () => {
      emi!.status = EmiStatus.PARTIALLY_PAID;
      emi!.outstandingPrincipal = 60000;
      emi!.outstandingInterest = 2000;
      emi!.outstandingPenalty = 0;

      const result = await service.createCollection('emi-id', asOfDate);

      expect(result.expectedAmount).toBe(62000);

      expect(createUpiCollection).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 62000,
        }),
      );
    });

    it('should create collection for an overdue EMI', async () => {
      emi!.dueDate = '2026-12-15';

      const result = await service.createCollection('emi-id', asOfDate);

      expect(result.status).toBe(CollectionStatus.PENDING);
      expect(result.paymentLink).toBe(paymentLink);
    });
  });

  describe('collection validation', () => {
    it('should reject collection for a future EMI', async () => {
      emi!.dueDate = '2026-12-22';

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('EMI is not due yet');

      expect(save).not.toHaveBeenCalled();
      expect(createUpiCollection).not.toHaveBeenCalled();
    });

    it('should reject collection for an already paid EMI', async () => {
      emi!.status = EmiStatus.PAID;

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('EMI is already paid');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject nonexistent EMI', async () => {
      emi = null;

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('EMI not found');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject nonexistent loan', async () => {
      loan = null;

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('Loan not found');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject loan that is not disbursed', async () => {
      loan!.status = 'BOOKED';

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('Loan is not eligible for collection');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject nonexistent partner', async () => {
      partner = null;

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('Partner not found');

      expect(save).not.toHaveBeenCalled();
    });

    it.each([0, -100, 10.5, Number.MAX_SAFE_INTEGER + 1])(
      'should reject invalid outstanding amount %s',
      async (amount) => {
        emi!.outstandingPrincipal = amount;
        emi!.outstandingInterest = 0;
        emi!.outstandingPenalty = 0;

        await expect(
          service.createCollection('emi-id', asOfDate),
        ).rejects.toThrow('Invalid outstanding EMI amount');

        expect(save).not.toHaveBeenCalled();
        expect(createUpiCollection).not.toHaveBeenCalled();
      },
    );
  });

  describe('existing collections', () => {
    it('should reuse existing UPI collection with payment link', async () => {
      existingCollection = createExistingCollection({
        paymentLink,
      });

      const result = await service.createCollection('emi-id', asOfDate);

      expect(result.id).toBe(existingCollection.id);
      expect(result.reference).toBe(existingCollection.reference);
      expect(result.paymentLink).toBe(paymentLink);

      expect(create).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(createUpiCollection).not.toHaveBeenCalled();
      expect(createLog).not.toHaveBeenCalled();
    });

    it('should reuse existing AutoNEFT collection', async () => {
      existingCollection = createExistingCollection({
        paymentMethod: PaymentMethod.AUTO_NEFT,
      });

      const result = await service.createCollection('emi-id', asOfDate);

      expect(result.id).toBe(existingCollection.id);
      expect(result.paymentMethod).toBe(PaymentMethod.AUTO_NEFT);
      expect(result.paymentLink).toBeNull();

      expect(create).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(createUpiCollection).not.toHaveBeenCalled();
      expect(createLog).not.toHaveBeenCalled();
    });

    it('should reuse existing partially paid collection', async () => {
      existingCollection = createExistingCollection({
        status: CollectionStatus.PARTIALLY_PAID,
        receivedAmount: 40000,
        paymentLink,
      });

      const result = await service.createCollection('emi-id', asOfDate);

      expect(result.status).toBe(CollectionStatus.PARTIALLY_PAID);
      expect(result.receivedAmount).toBe(40000);
      expect(result.expectedAmount).toBe(115000);

      expect(create).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    it('should retry UPI link generation for existing collection', async () => {
      existingCollection = createExistingCollection();

      const result = await service.createCollection('emi-id', asOfDate);

      expect(result.id).toBe('collection-id');
      expect(result.reference).toBe('COL-TEST-001');
      expect(result.paymentLink).toBe(paymentLink);

      expect(create).not.toHaveBeenCalled();
      expect(createUpiCollection).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledTimes(1);
      expect(createLog).not.toHaveBeenCalled();
    });
  });

  describe('bank API failure and recovery', () => {
    it('should save collection record before bank API failure', async () => {
      createUpiCollection.mockRejectedValueOnce(
        new ServiceUnavailableException('Bank unavailable'),
      );

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('Bank unavailable');

      expect(existingCollection).toMatchObject({
        id: 'collection-id',
        paymentMethod: PaymentMethod.UPI,
        paymentLink: null,
        status: CollectionStatus.PENDING,
      });

      expect(create).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledTimes(1);
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(createLog).toHaveBeenCalledTimes(1);
    });

    it('should recover missing payment link without duplicate collection', async () => {
      createUpiCollection.mockRejectedValueOnce(
        new ServiceUnavailableException('Bank unavailable'),
      );

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('Bank unavailable');

      const originalId = existingCollection!.id;
      const originalReference = existingCollection!.reference;

      const result = await service.createCollection('emi-id', asOfDate);

      expect(result.id).toBe(originalId);
      expect(result.reference).toBe(originalReference);
      expect(result.paymentLink).toBe(paymentLink);

      expect(create).toHaveBeenCalledTimes(1);
      expect(createLog).toHaveBeenCalledTimes(1);
      expect(createUpiCollection).toHaveBeenCalledTimes(2);
      expect(save).toHaveBeenCalledTimes(2);
    });

    it('should reject link generation if EMI no longer exists', async () => {
      repositoryFindOne.mockResolvedValueOnce(null);

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('EMI not found');

      expect(createUpiCollection).not.toHaveBeenCalled();
      expect(save).toHaveBeenCalledTimes(1);
    });
  });

  describe('payment link persistence', () => {
    it('should preserve link already saved by another request', async () => {
      const originalLink = 'upi://pay?tr=ORIGINAL';

      existingCollection = createExistingCollection();

      createUpiCollection.mockImplementationOnce(async () => {
        existingCollection!.paymentLink = originalLink;

        return {
          data: {
            paymentLink,
          },
        };
      });

      const result = await service.createCollection('emi-id', asOfDate);

      expect(result.paymentLink).toBe(originalLink);
      expect(save).not.toHaveBeenCalled();
    });

    it('should reject link update when collection no longer exists', async () => {
      existingCollection = createExistingCollection();

      createUpiCollection.mockImplementationOnce(async () => {
        existingCollection = null;

        return {
          data: {
            paymentLink,
          },
        };
      });

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('Collection not found');

      expect(save).not.toHaveBeenCalled();
    });

    it('should reject link update when collection becomes inactive', async () => {
      existingCollection = createExistingCollection();

      createUpiCollection.mockImplementationOnce(async () => {
        existingCollection!.status = CollectionStatus.COMPLETED;

        return {
          data: {
            paymentLink,
          },
        };
      });

      await expect(
        service.createCollection('emi-id', asOfDate),
      ).rejects.toThrow('Collection is no longer active');

      expect(save).not.toHaveBeenCalled();
    });
  });

  describe('audit logging', () => {
    it('should create audit log for new collection', async () => {
      const result = await service.createCollection('emi-id', asOfDate);

      expect(createLog).toHaveBeenCalledWith(
        {
          action: 'COLLECTION_CREATED',
          entityType: 'Collection',
          entityId: result.id,
          actorType: AuditActorType.SYSTEM,
          actorId: null,
          correlationId: null,
          previousData: null,
          newData: {
            loanId: 'loan-id',
            emiId: 'emi-id',
            paymentMethod: PaymentMethod.UPI,
            expectedAmount: 115000,
            receivedAmount: 0,
            reference: result.reference,
            status: CollectionStatus.PENDING,
          },
        },
        manager,
      );

      expect(createLog).toHaveBeenCalledTimes(1);
    });

    it('should not create duplicate audit log on repeated request', async () => {
      const firstResult = await service.createCollection('emi-id', asOfDate);

      const secondResult = await service.createCollection('emi-id', asOfDate);

      expect(secondResult).toEqual(firstResult);

      expect(create).toHaveBeenCalledTimes(1);
      expect(createLog).toHaveBeenCalledTimes(1);
      expect(createUpiCollection).toHaveBeenCalledTimes(1);
    });
  });
});
