import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { fileURLToPath } from 'node:url';

import { getPostgresConfig } from './database.config.js';
import { envValidationSchema } from './env.validation.js';

import { Partner } from '../partner/entities/partner.entity.js';
import { Loan } from '../loan/entities/loan.entity.js';
import { LenderShare } from '../loan/entities/lender-share.entity.js';
import { Disbursement } from '../disbursement/entities/disbursement.entity.js';
import { Payment } from '../repayment/entities/payment.entity.js';
import { Allocation } from '../repayment/entities/allocation.entity.js';
import { WebhookEvent } from '../webhook/entities/webhook-event.entity.js';
import { AuditLog } from '../audit/entities/audit-log.entity.js';
import { User } from '../user/entities/user.entity.js';
import { Emi } from '../repayment/entities/emi.entity.js';
import { Collection } from '../repayment/entities/collection.entity.js';
import { IdempotencyKey } from '../partner/entities/idempotency-key.entity.js';
import { Settlement } from '../finance/entities/settlement.entity.js';
import { ReconciliationBatch } from '../finance/entities/reconciliation-batch.entity.js';
import { ReconciliationRecord } from '../finance/entities/reconciliation-record.entity.js';

const { error, value } = envValidationSchema.validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

const configService = new ConfigService(value);

/** DataSource used by the TypeORM migration CLI. */
export default new DataSource({
  ...getPostgresConfig(configService),
  entities: [
    Partner,
    Loan,
    LenderShare,
    Disbursement,
    Payment,
    Allocation,
    WebhookEvent,
    AuditLog,
    User,
    Emi,
    Collection,
    IdempotencyKey,
    Settlement,
    ReconciliationBatch,
    ReconciliationRecord,
  ],
  migrations: [fileURLToPath(new URL('../migrations/*.js', import.meta.url))],
  migrationsTableName: 'migrations',
});
