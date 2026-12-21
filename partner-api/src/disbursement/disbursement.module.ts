import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Disbursement } from './entities/disbursement.entity.js';
import { DisbursementAdapter } from './adapters/disbursement.adapter.js';
import { DisbursementService } from './disbursement.service.js';
import { AuditModule } from '../audit/audit.module.js';
import { RepaymentModule } from '../repayment/repayment.module.js';

@Module({
  imports: [
    ConfigModule,
    AuditModule,
    RepaymentModule,
    TypeOrmModule.forFeature([Disbursement]),

    HttpModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        baseURL: configService.getOrThrow<string>('BANK_BASE_URL'),
        timeout: configService.getOrThrow<number>('BANK_REQUEST_TIMEOUT_MS'),
      }),
    }),
  ],
  providers: [DisbursementAdapter, DisbursementService],
  exports: [DisbursementAdapter, DisbursementService],
})
export class DisbursementModule {}
