import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceController } from './finance.controller.js';
import { Settlement } from './entities/settlement.entity.js';
import { SettlementService } from './settlement/settlement.service.js';
import { SettlementQueueService } from './settlement/settlement-queue.service.js';
import { SettlementProcessor } from './settlement/settlement.processor.js';
import { SettlementSchedulerService } from './settlement/settlement-scheduler.service.js';
import {
  SETTLEMENT_QUEUE,
  RECONCILIATION_QUEUE,
  RECONCILIATION_REVIEW_QUEUE,
} from './queues/finance-queue.constants.js';
import { ReconciliationBatch } from './entities/reconciliation-batch.entity.js';
import { ReconciliationRecord } from './entities/reconciliation-record.entity.js';
import { StatementStreamService } from './reconciliation/statement-stream.service.js';
import { ReconciliationMatcherService } from './reconciliation/reconciliation-matcher.service.js';
import { ReconciliationService } from './reconciliation/reconciliation.service.js';
import { ReconciliationController } from './reconciliation/reconciliation.controller.js';
import { ReconciliationQueueService } from './reconciliation/reconciliation-queue.service.js';
import { ReconciliationProcessor } from './reconciliation/reconciliation.processor.js';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      Settlement,
      ReconciliationBatch,
      ReconciliationRecord,
    ]),
    BullModule.registerQueue(
      {
        name: SETTLEMENT_QUEUE,
      },
      {
        name: RECONCILIATION_QUEUE,
      },
      {
        name: RECONCILIATION_REVIEW_QUEUE,
      },
    ),
  ],
  controllers: [FinanceController, ReconciliationController],
  providers: [
    SettlementService,
    SettlementQueueService,
    SettlementProcessor,
    SettlementSchedulerService,
    StatementStreamService,
    ReconciliationMatcherService,
    ReconciliationService,
    ReconciliationQueueService,
    ReconciliationProcessor,
  ],
  exports: [
    SettlementService,
    SettlementQueueService,
    ReconciliationService,
    ReconciliationQueueService,
  ],
})
export class FinanceModule {}
