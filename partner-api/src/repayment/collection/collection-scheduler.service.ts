import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { Emi, EmiStatus } from '../entities/emi.entity.js';
import { Collection } from '../entities/collection.entity.js';
import { Loan } from '../../loan/entities/loan.entity.js';
import { CollectionService } from './collection.service.js';
import { ACTIVE_COLLECTION_STATUSES } from './collection.constants.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';

@Injectable()
export class CollectionSchedulerService {
  private readonly logger = new Logger(CollectionSchedulerService.name);

  private isRunning = false;

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly collectionService: CollectionService,
  ) {}

  /** Generates collections for due and unpaid EMIs. */
  @Cron(CronExpression.EVERY_MINUTE)
  async generateDueCollections(): Promise<void> {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;

    try {
      const today = new Date().toISOString().slice(0, 10);

      const dueEmis = await this.dataSource
        .getRepository(Emi)
        .createQueryBuilder('emi')
        .innerJoin(Loan, 'loan', 'loan.id = emi.loanId')
        .where('loan.status = :loanStatus', {
          loanStatus: 'DISBURSED',
        })
        .andWhere('emi.dueDate <= :today', { today })
        .andWhere('emi.status IN (:...emiStatuses)', {
          emiStatuses: [EmiStatus.PENDING, EmiStatus.PARTIALLY_PAID],
        })
        .andWhere(
          `(
            emi.outstandingPrincipal +
            emi.outstandingInterest +
            emi.outstandingPenalty
          ) > 0`,
        )
        .andWhere((qb) => {
          const subQuery = qb
            .subQuery()
            .select('1')
            .from(Collection, 'collection')
            .where('collection.emiId = emi.id')
            .andWhere('collection.status IN (:...activeStatuses)')
            .andWhere(
              `(
                collection.paymentMethod = :autoNeft
                OR collection.paymentLink IS NOT NULL
              )`,
            )
            .getQuery();

          return `NOT EXISTS ${subQuery}`;
        })
        .setParameters({
          activeStatuses: [...ACTIVE_COLLECTION_STATUSES],
          autoNeft: PaymentMethod.AUTO_NEFT,
        })
        .orderBy('emi.dueDate', 'ASC')
        .addOrderBy('emi.id', 'ASC')
        .getMany();

      if (dueEmis.length === 0) {
        return;
      }

      this.logger.log(`Found ${dueEmis.length} EMIs requiring collections`);

      for (const emi of dueEmis) {
        try {
          await this.collectionService.createCollection(emi.id);

          this.logger.log(`Collection ready for EMI ${emi.id}`);
        } catch (error) {
          this.logger.error(
            `Collection generation failed for EMI ${emi.id}`,
            error instanceof Error ? error.stack : String(error),
          );
        }
      }
    } catch (error) {
      this.logger.error(
        'Due collection generation failed',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.isRunning = false;
    }
  }
}
