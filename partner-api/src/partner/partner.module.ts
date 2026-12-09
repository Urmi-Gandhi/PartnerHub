import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoanModule } from '../loan/loan.module.js';
import { PartnerController } from './partner.controller.js';
import { PartnerService } from './partner.service.js';
import { Partner } from './entities/partner.entity.js';

@Module({
  imports: [LoanModule, TypeOrmModule.forFeature([Partner])],
  controllers: [PartnerController],
  providers: [PartnerService],
})
export class PartnerModule {}
