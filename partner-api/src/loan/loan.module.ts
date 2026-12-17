import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RepaymentModule } from '../repayment/repayment.module.js';
import { LoanService } from './loan.service.js';
import { LoanController } from './loan.controller.js';
import { Loan } from './entities/loan.entity.js';
import { LenderShare } from './entities/lender-share.entity.js';
import { AuthModule } from '../auth/auth.module.js';
import { ParsePartnerRefPipe } from '../partner/pipes/parse-partner-ref.pipe.js';
import { AuditModule } from '../audit/audit.module.js';
import { DisbursementModule } from '../disbursement/disbursement.module.js';

@Module({
  imports: [
    RepaymentModule,
    TypeOrmModule.forFeature([Loan, LenderShare]),
    AuthModule,
    AuditModule,
    DisbursementModule,
  ],
  providers: [LoanService, ParsePartnerRefPipe],
  exports: [LoanService],
  controllers: [LoanController],
})
export class LoanModule {}
