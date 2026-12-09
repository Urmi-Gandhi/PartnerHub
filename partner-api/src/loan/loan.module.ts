import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RepaymentModule } from '../repayment/repayment.module.js';
import { LoanService } from './loan.service.js';
import { LoanController } from './loan.controller.js';
import { Loan } from './entities/loan.entity.js';
import { LenderShare } from './entities/lender-share.entity.js';

@Module({
  imports: [RepaymentModule, TypeOrmModule.forFeature([Loan, LenderShare])],
  providers: [LoanService],
  exports: [LoanService],
  controllers: [LoanController],
})
export class LoanModule {}
