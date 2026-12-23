import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Settlement } from '../entities/settlement.entity.js';
import {
  Allocation,
  AllocationComponent,
} from '../../repayment/entities/allocation.entity.js';
import { LenderType } from '../../loan/entities/lender-share.entity.js';
import { getSettlementDateRange } from './settlement-date.util.js';
import type {
  SettlementAllocationTotal,
  SettlementTotals,
} from './settlement.interface.js';

@Injectable()
export class SettlementService {
  constructor(private readonly dataSource: DataSource) {}

  /** Converts a database aggregate into a safe integer amount. */
  private parseAmount(value: string): number {
    const amount = Number(value);

    if (!Number.isSafeInteger(amount) || amount < 0) {
      throw new Error('Invalid settlement amount.');
    }

    return amount;
  }

  /** Groups principal and interest totals by lender. */
  private buildLenderTotals(
    allocations: SettlementAllocationTotal[],
  ): SettlementTotals[] {
    return Object.values(LenderType).map((lenderType) => {
      const principal = allocations.find(
        (allocation) =>
          allocation.lenderType === lenderType &&
          allocation.component === AllocationComponent.PRINCIPAL,
      );

      const interest = allocations.find(
        (allocation) =>
          allocation.lenderType === lenderType &&
          allocation.component === AllocationComponent.INTEREST,
      );

      return {
        lenderType,
        principalAmount: this.parseAmount(principal?.total ?? '0'),
        interestAmount: this.parseAmount(interest?.total ?? '0'),
      };
    });
  }

  /** Calculates and persists daily settlement totals for every lender. */
  async generateSettlement(settlementDate: string): Promise<Settlement[]> {
    const { start, end } = getSettlementDateRange(settlementDate);

    return this.dataSource.transaction(async (manager) => {
      // Prevent concurrent settlement calculations for the same date.
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `settlement:${settlementDate}`,
      ]);

      const allocations = await manager
        .createQueryBuilder(Allocation, 'allocation')
        .select('allocation.lenderType', 'lenderType')
        .addSelect('allocation.component', 'component')
        .addSelect('SUM(allocation.amount)', 'total')
        .where('allocation.createdAt >= :start', { start })
        .andWhere('allocation.createdAt < :end', { end })
        .andWhere('allocation.component IN (:...components)', {
          components: [
            AllocationComponent.PRINCIPAL,
            AllocationComponent.INTEREST,
          ],
        })
        .groupBy('allocation.lenderType')
        .addGroupBy('allocation.component')
        .getRawMany<SettlementAllocationTotal>();

      const totals = this.buildLenderTotals(allocations);

      const repository = manager.getRepository(Settlement);

      await repository.upsert(
        totals.map((total) => ({
          settlementDate,
          ...total,
        })),
        ['settlementDate', 'lenderType'],
      );

      return repository.find({
        where: { settlementDate },
        order: { lenderType: 'ASC' },
      });
    });
  }

  /** Retrieves settlement records ordered by most recent date. */
  async getSettlements(): Promise<Settlement[]> {
    return this.dataSource.getRepository(Settlement).find({
      order: {
        settlementDate: 'DESC',
        lenderType: 'ASC',
      },
    });
  }
}
