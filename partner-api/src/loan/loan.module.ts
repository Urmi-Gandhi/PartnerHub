import { Module } from '@nestjs/common';
import { RepaymentModule } from '../repayment/repayment.module.js';
import { LoanService } from './loan.service.js';
import { LoanController } from './loan.controller.js';

@Module({
  imports: [RepaymentModule],
  providers: [LoanService],
  exports: [LoanService],
  controllers: [LoanController],
})
export class LoanModule {}
