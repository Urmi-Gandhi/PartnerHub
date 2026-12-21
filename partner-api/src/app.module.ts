import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PartnerModule } from './partner/partner.module.js';
import { LoanModule } from './loan/loan.module.js';
import { DisbursementModule } from './disbursement/disbursement.module.js';
import { RepaymentModule } from './repayment/repayment.module.js';

import { envValidationSchema } from './config/env.validation.js';
import { getDatabaseConfig } from './config/database.config.js';
import { WebhookModule } from './webhook/webhook.module.js';
import { AuditModule } from './audit/audit.module.js';
import { UserModule } from './user/user.module.js';
import { AuthModule } from './auth/auth.module.js';
import { FinanceModule } from './finance/finance.module.js';

import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware.js';
import { RedisModule } from './redis/redis.module.js';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: getDatabaseConfig,
    }),
    PartnerModule,
    LoanModule,
    DisbursementModule,
    RepaymentModule,
    WebhookModule,
    AuditModule,
    UserModule,
    AuthModule,
    FinanceModule,
    RedisModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule implements NestModule {
  /** Registers middleware for all application routes. */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('{*path}');
  }
}
