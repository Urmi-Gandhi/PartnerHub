import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AllocationService } from './allocation/allocation.service.js';
import { Payment } from './entities/payment.entity.js';
import { Allocation } from './entities/allocation.entity.js';
import { Emi } from './entities/emi.entity.js';
import { Collection } from './entities/collection.entity.js';
import { EmiCalculatorService } from './emi/emi-calculator.service.js';
import { EmiService } from './emi/emi.service.js';
import { CollectionService } from './collection/collection.service.js';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CollectionAdapter } from './adapters/collection.adapter.js';
import { RepaymentController } from './repayment.controller.js';
import { AuthModule } from '../auth/auth.module.js';
import { PaymentService } from './payment/payment.service.js';
import { AuditModule } from '../audit/audit.module.js';
import { RepaymentQueryService } from './repayment-query.service.js';
import { CollectionSchedulerService } from './collection/collection-scheduler.service.js';

@Module({
  imports: [
    ConfigModule,
    AuthModule,
    AuditModule,
    TypeOrmModule.forFeature([Payment, Allocation, Emi, Collection]),
    HttpModule.registerAsync({
      imports: [ConfigModule, AuthModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        baseURL: configService.getOrThrow<string>('BANK_BASE_URL'),
        timeout: configService.getOrThrow<number>('BANK_REQUEST_TIMEOUT_MS'),
        maxRedirects: 0,
      }),
    }),
  ],
  controllers: [RepaymentController],
  providers: [
    AllocationService,
    EmiCalculatorService,
    EmiService,
    CollectionService,
    CollectionAdapter,
    PaymentService,
    RepaymentQueryService,
    CollectionSchedulerService,
  ],
  exports: [
    AllocationService,
    EmiCalculatorService,
    EmiService,
    CollectionService,
    PaymentService,
  ],
})
export class RepaymentModule {}
