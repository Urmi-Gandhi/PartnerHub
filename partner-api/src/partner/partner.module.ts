import { Module } from '@nestjs/common';
import { PartnerService } from './partner.service.js';
import { PartnerController } from './partner.controller.js';
import { LoanModule } from '../loan/loan.module.js';

@Module({
  imports: [LoanModule],
  providers: [PartnerService],
  controllers: [PartnerController],
})
export class PartnerModule {}
