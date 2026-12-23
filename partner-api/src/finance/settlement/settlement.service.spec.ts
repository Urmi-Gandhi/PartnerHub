import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { SettlementService } from './settlement.service.js';
import { Settlement } from '../entities/settlement.entity.js';
import {
  Allocation,
  AllocationComponent,
} from '../../repayment/entities/allocation.entity.js';
import { LenderType } from '../../loan/entities/lender-share.entity.js';

describe('SettlementService', () => {
  let service: SettlementService;

  const settlementDate = '2026-12-21';

  const getRawMany = vi.fn();
  const upsert = vi.fn();
  const find = vi.fn();
  const query = vi.fn();

  const queryBuilder = {
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    addGroupBy: vi.fn().mockReturnThis(),
    getRawMany,
  };

  const repository = {
    upsert,
    find,
  };

  const manager = {
    query,
    createQueryBuilder: vi.fn(() => queryBuilder),
    getRepository: vi.fn(() => repository),
  };

  const dataSource = {
    transaction: vi.fn(
      async (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback(manager as unknown as EntityManager),
    ),
    getRepository: vi.fn(() => repository),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    getRawMany.mockResolvedValue([]);
    upsert.mockResolvedValue({});
    find.mockResolvedValue([]);
    query.mockResolvedValue([]);

    const module = await Test.createTestingModule({
      providers: [
        SettlementService,
        {
          provide: DataSource,
          useValue: dataSource,
        },
      ],
    }).compile();

    service = module.get(SettlementService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should calculate principal and interest per lender', async () => {
    getRawMany.mockResolvedValue([
      {
        lenderType: LenderType.BANK,
        component: AllocationComponent.PRINCIPAL,
        total: '80000',
      },
      {
        lenderType: LenderType.BANK,
        component: AllocationComponent.INTEREST,
        total: '8000',
      },
      {
        lenderType: LenderType.NBFC,
        component: AllocationComponent.PRINCIPAL,
        total: '20000',
      },
      {
        lenderType: LenderType.NBFC,
        component: AllocationComponent.INTEREST,
        total: '2000',
      },
    ]);

    await service.generateSettlement(settlementDate);

    expect(upsert).toHaveBeenCalledWith(
      expect.arrayContaining([
        {
          settlementDate,
          lenderType: LenderType.BANK,
          principalAmount: 80000,
          interestAmount: 8000,
        },
        {
          settlementDate,
          lenderType: LenderType.NBFC,
          principalAmount: 20000,
          interestAmount: 2000,
        },
      ]),
      ['settlementDate', 'lenderType'],
    );

    expect(upsert.mock.calls[0][0]).toHaveLength(2);
  });

  it('should create zero totals when no allocations exist', async () => {
    await service.generateSettlement(settlementDate);

    expect(upsert).toHaveBeenCalledWith(
      expect.arrayContaining([
        {
          settlementDate,
          lenderType: LenderType.BANK,
          principalAmount: 0,
          interestAmount: 0,
        },
        {
          settlementDate,
          lenderType: LenderType.NBFC,
          principalAmount: 0,
          interestAmount: 0,
        },
      ]),
      ['settlementDate', 'lenderType'],
    );
  });

  it('should default missing components to zero', async () => {
    getRawMany.mockResolvedValue([
      {
        lenderType: LenderType.BANK,
        component: AllocationComponent.PRINCIPAL,
        total: '80000',
      },
    ]);

    await service.generateSettlement(settlementDate);

    expect(upsert).toHaveBeenCalledWith(
      expect.arrayContaining([
        {
          settlementDate,
          lenderType: LenderType.BANK,
          principalAmount: 80000,
          interestAmount: 0,
        },
      ]),
      ['settlementDate', 'lenderType'],
    );
  });

  it('should acquire an advisory transaction lock', async () => {
    await service.generateSettlement(settlementDate);

    expect(query).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock(hashtext($1))',
      [`settlement:${settlementDate}`],
    );
  });

  it('should query allocations within UTC date boundaries', async () => {
    await service.generateSettlement(settlementDate);

    expect(manager.createQueryBuilder).toHaveBeenCalledWith(
      Allocation,
      'allocation',
    );

    expect(queryBuilder.where).toHaveBeenCalledWith(
      'allocation.createdAt >= :start',
      {
        start: new Date('2026-12-21T00:00:00.000Z'),
      },
    );

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'allocation.createdAt < :end',
      {
        end: new Date('2026-12-22T00:00:00.000Z'),
      },
    );
  });

  it('should aggregate principal and interest only', async () => {
    await service.generateSettlement(settlementDate);

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'allocation.component IN (:...components)',
      {
        components: [
          AllocationComponent.PRINCIPAL,
          AllocationComponent.INTEREST,
        ],
      },
    );
  });

  it('should group allocations by lender and component', async () => {
    await service.generateSettlement(settlementDate);

    expect(queryBuilder.groupBy).toHaveBeenCalledWith('allocation.lenderType');

    expect(queryBuilder.addGroupBy).toHaveBeenCalledWith(
      'allocation.component',
    );
  });

  it.each(['9007199254740992', '-100', 'invalid', '10.5'])(
    'should reject invalid aggregate amount: %s',
    async (total) => {
      getRawMany.mockResolvedValue([
        {
          lenderType: LenderType.BANK,
          component: AllocationComponent.PRINCIPAL,
          total,
        },
      ]);

      await expect(service.generateSettlement(settlementDate)).rejects.toThrow(
        'Invalid settlement amount.',
      );

      expect(upsert).not.toHaveBeenCalled();
    },
  );

  it('should reject invalid dates before starting a transaction', async () => {
    await expect(service.generateSettlement('invalid-date')).rejects.toThrow(
      'Invalid settlement date.',
    );

    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('should propagate database errors', async () => {
    getRawMany.mockRejectedValueOnce(new Error('Database unavailable'));

    await expect(service.generateSettlement(settlementDate)).rejects.toThrow(
      'Database unavailable',
    );

    expect(upsert).not.toHaveBeenCalled();
  });

  it('should retrieve settlements in descending date order', async () => {
    await service.getSettlements();

    expect(dataSource.getRepository).toHaveBeenCalledWith(Settlement);

    expect(find).toHaveBeenCalledWith({
      order: {
        settlementDate: 'DESC',
        lenderType: 'ASC',
      },
    });
  });
});
