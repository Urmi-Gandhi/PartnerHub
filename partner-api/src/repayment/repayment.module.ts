import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AllocationService } from './allocation/allocation.service.js';
import { Payment } from './entities/payment.entity.js';
import { Allocation } from './entities/allocation.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Payment, Allocation])],
  providers: [AllocationService],
  exports: [AllocationService],
})
export class RepaymentModule {}
