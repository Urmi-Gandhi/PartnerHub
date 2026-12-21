import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import type { DataSource } from 'typeorm';

import { CollectionSchedulerService } from './collection-scheduler.service.js';
import type { CollectionService } from './collection.service.js';

import { Emi, EmiStatus } from '../entities/emi.entity.js';
import { Collection } from '../entities/collection.entity.js';
import { Loan } from '../../loan/entities/loan.entity.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { ACTIVE_COLLECTION_STATUSES } from './collection.constants.js';

describe('CollectionSchedulerService', () => {
  let service: CollectionSchedulerService;
  let loggerErrorSpy: ReturnType<typeof vi.spyOn>;

  const createCollection = vi.fn();
  const getRepository = vi.fn();
  const getMany = vi.fn();

  const subQueryBuilder = {
    select: vi.fn(),
    from: vi.fn(),
    where: vi.fn(),
    andWhere: vi.fn(),
    getQuery: vi.fn(),
  };

  const queryBuilder = {
    innerJoin: vi.fn(),
    where: vi.fn(),
    andWhere: vi.fn(),
    subQuery: vi.fn(),
    setParameters: vi.fn(),
    orderBy: vi.fn(),
    addOrderBy: vi.fn(),
    getMany,
  };

  /** Creates an EMI fixture for scheduler tests. */
  function createEmi(id: string): Emi {
    return Object.assign(new Emi(), {
      id,
      status: EmiStatus.PENDING,
      dueDate: '2026-12-21',
    });
  }

  beforeEach(() => {
    vi.resetAllMocks();

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T10:00:00.000Z'));

    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    loggerErrorSpy = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});

    subQueryBuilder.select.mockReturnValue(subQueryBuilder);
    subQueryBuilder.from.mockReturnValue(subQueryBuilder);
    subQueryBuilder.where.mockReturnValue(subQueryBuilder);
    subQueryBuilder.andWhere.mockReturnValue(subQueryBuilder);

    subQueryBuilder.getQuery.mockReturnValue('(SELECT 1 FROM collections)');

    queryBuilder.innerJoin.mockReturnValue(queryBuilder);
    queryBuilder.where.mockReturnValue(queryBuilder);
    queryBuilder.setParameters.mockReturnValue(queryBuilder);
    queryBuilder.orderBy.mockReturnValue(queryBuilder);
    queryBuilder.addOrderBy.mockReturnValue(queryBuilder);
    queryBuilder.subQuery.mockReturnValue(subQueryBuilder);

    queryBuilder.andWhere.mockImplementation((condition: unknown) => {
      if (typeof condition === 'function') {
        condition(queryBuilder);
      }

      return queryBuilder;
    });

    getMany.mockResolvedValue([]);

    getRepository.mockReturnValue({
      createQueryBuilder: vi.fn().mockReturnValue(queryBuilder),
    });

    createCollection.mockResolvedValue({
      id: 'collection-id',
    });

    const dataSource = {
      getRepository,
    } as unknown as DataSource;

    const collectionService = {
      createCollection,
    } as unknown as CollectionService;

    service = new CollectionSchedulerService(dataSource, collectionService);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('collection generation', () => {
    it('should skip generation when no eligible EMIs exist', async () => {
      getMany.mockResolvedValue([]);

      await service.generateDueCollections();

      expect(getMany).toHaveBeenCalledOnce();
      expect(createCollection).not.toHaveBeenCalled();
    });

    it('should generate collection for one eligible EMI', async () => {
      getMany.mockResolvedValue([createEmi('emi-1')]);

      await service.generateDueCollections();

      expect(createCollection).toHaveBeenCalledOnce();
      expect(createCollection).toHaveBeenCalledWith('emi-1');
    });

    it('should generate collections for multiple eligible EMIs', async () => {
      getMany.mockResolvedValue([
        createEmi('emi-1'),
        createEmi('emi-2'),
        createEmi('emi-3'),
      ]);

      await service.generateDueCollections();

      expect(createCollection).toHaveBeenCalledTimes(3);

      expect(createCollection).toHaveBeenNthCalledWith(1, 'emi-1');

      expect(createCollection).toHaveBeenNthCalledWith(2, 'emi-2');

      expect(createCollection).toHaveBeenNthCalledWith(3, 'emi-3');
    });
  });

  describe('error handling', () => {
    it('should continue processing when one collection fails', async () => {
      getMany.mockResolvedValue([
        createEmi('emi-1'),
        createEmi('emi-2'),
        createEmi('emi-3'),
      ]);

      createCollection.mockRejectedValueOnce(new Error('Bank unavailable'));

      await expect(service.generateDueCollections()).resolves.toBeUndefined();

      expect(createCollection).toHaveBeenCalledTimes(3);

      expect(createCollection).toHaveBeenCalledWith('emi-2');
      expect(createCollection).toHaveBeenCalledWith('emi-3');

      expect(loggerErrorSpy).toHaveBeenCalledWith(
        'Collection generation failed for EMI emi-1',
        expect.stringContaining('Bank unavailable'),
      );
    });

    it('should handle database query failure', async () => {
      getMany.mockRejectedValueOnce(new Error('Database unavailable'));

      await expect(service.generateDueCollections()).resolves.toBeUndefined();

      expect(createCollection).not.toHaveBeenCalled();

      expect(loggerErrorSpy).toHaveBeenCalledWith(
        'Due collection generation failed',
        expect.stringContaining('Database unavailable'),
      );
    });

    it('should allow next execution after database failure', async () => {
      getMany.mockRejectedValueOnce(new Error('Database unavailable'));

      await service.generateDueCollections();

      getMany.mockResolvedValue([createEmi('emi-1')]);

      await service.generateDueCollections();

      expect(getMany).toHaveBeenCalledTimes(2);
      expect(createCollection).toHaveBeenCalledOnce();
      expect(createCollection).toHaveBeenCalledWith('emi-1');
    });

    it('should allow next execution after collection failure', async () => {
      getMany.mockResolvedValue([createEmi('emi-1')]);

      createCollection.mockRejectedValueOnce(new Error('Bank unavailable'));

      await service.generateDueCollections();
      await service.generateDueCollections();

      expect(getMany).toHaveBeenCalledTimes(2);
      expect(createCollection).toHaveBeenCalledTimes(2);
    });
  });

  describe('overlapping execution prevention', () => {
    it('should skip execution while previous execution is running', async () => {
      let resolveQuery!: (emis: Emi[]) => void;

      getMany.mockReturnValueOnce(
        new Promise<Emi[]>((resolve) => {
          resolveQuery = resolve;
        }),
      );

      const firstExecution = service.generateDueCollections();

      try {
        await service.generateDueCollections();

        expect(getMany).toHaveBeenCalledOnce();
        expect(createCollection).not.toHaveBeenCalled();
      } finally {
        resolveQuery([createEmi('emi-1')]);
        await firstExecution;
      }

      expect(createCollection).toHaveBeenCalledOnce();
      expect(createCollection).toHaveBeenCalledWith('emi-1');
    });

    it('should allow execution after previous execution completes', async () => {
      getMany.mockResolvedValue([]);

      await service.generateDueCollections();

      getMany.mockResolvedValue([createEmi('emi-1')]);

      await service.generateDueCollections();

      expect(getMany).toHaveBeenCalledTimes(2);
      expect(createCollection).toHaveBeenCalledOnce();
    });
  });

  describe('query conditions', () => {
    it('should query due and unpaid EMIs for disbursed loans', async () => {
      await service.generateDueCollections();

      expect(getRepository).toHaveBeenCalledWith(Emi);

      expect(queryBuilder.innerJoin).toHaveBeenCalledWith(
        Loan,
        'loan',
        'loan.id = emi.loanId',
      );

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'loan.status = :loanStatus',
        {
          loanStatus: 'DISBURSED',
        },
      );

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'emi.dueDate <= :today',
        {
          today: '2026-12-21',
        },
      );

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'emi.status IN (:...emiStatuses)',
        {
          emiStatuses: [EmiStatus.PENDING, EmiStatus.PARTIALLY_PAID],
        },
      );

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringMatching(
          /emi\.outstandingPrincipal\s*\+\s*emi\.outstandingInterest\s*\+\s*emi\.outstandingPenalty\s*\)\s*>\s*0/,
        ),
      );
    });

    it('should exclude EMIs with ready active collections', async () => {
      await service.generateDueCollections();

      expect(queryBuilder.subQuery).toHaveBeenCalledOnce();

      expect(subQueryBuilder.select).toHaveBeenCalledWith('1');

      expect(subQueryBuilder.from).toHaveBeenCalledWith(
        Collection,
        'collection',
      );

      expect(subQueryBuilder.where).toHaveBeenCalledWith(
        'collection.emiId = emi.id',
      );

      expect(subQueryBuilder.andWhere).toHaveBeenCalledWith(
        'collection.status IN (:...activeStatuses)',
      );

      expect(subQueryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringMatching(
          /collection\.paymentMethod = :autoNeft\s+OR collection\.paymentLink IS NOT NULL/,
        ),
      );

      expect(queryBuilder.setParameters).toHaveBeenCalledWith({
        activeStatuses: [...ACTIVE_COLLECTION_STATUSES],
        autoNeft: PaymentMethod.AUTO_NEFT,
      });

      const subQueryCondition = queryBuilder.andWhere.mock.calls
        .map(([condition]) => condition)
        .find((condition) => typeof condition === 'function');

      expect(subQueryCondition).toBeDefined();

      expect(subQueryCondition(queryBuilder)).toBe(
        'NOT EXISTS (SELECT 1 FROM collections)',
      );
    });

    it('should order eligible EMIs by due date and ID', async () => {
      await service.generateDueCollections();

      expect(queryBuilder.orderBy).toHaveBeenCalledWith('emi.dueDate', 'ASC');

      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('emi.id', 'ASC');
    });
  });
});
