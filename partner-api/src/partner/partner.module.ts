import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoanModule } from '../loan/loan.module.js';
import { PartnerController } from './partner.controller.js';
import { PartnerService } from './partner.service.js';
import { Partner } from './entities/partner.entity.js';
import { ParsePartnerRefPipe } from './pipes/parse-partner-ref.pipe.js';
import { PartnerApiKeyGuard } from './guards/partner-api-key.guard.js';

@Module({
  imports: [LoanModule, TypeOrmModule.forFeature([Partner])],
  controllers: [PartnerController],
  providers: [PartnerService, ParsePartnerRefPipe, PartnerApiKeyGuard],
})
export class PartnerModule {}
