import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PartnerModule } from './partner/partner.module.js';
import { LoanModule } from './loan/loan.module.js';
import { DisbursementModule } from './disbursement/disbursement.module.js';
import { RepaymentModule } from './repayment/repayment.module.js';

@Module({
  imports: [PartnerModule, LoanModule, DisbursementModule, RepaymentModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
