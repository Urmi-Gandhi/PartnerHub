import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Disbursement } from './entities/disbursement.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Disbursement])],
})
export class DisbursementModule {}
