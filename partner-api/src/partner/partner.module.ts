import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Partner } from './entities/partner.entity.js';
import { PartnerController } from './partner.controller.js';
import { PartnerService } from './partner.service.js';
import { LoanModule } from '../loan/loan.module.js';
import { ParsePartnerRefPipe } from './pipes/parse-partner-ref.pipe.js';
import { PartnerApiKeyGuard } from './guards/partner-api-key.guard.js';
import { RedisModule } from '../redis/redis.module.js';
import { PartnerRequestCountService } from './partner-request-count.service.js';
import { PartnerRequestCountInterceptor } from './interceptors/partner-request-count.interceptor.js';
import { IdempotencyKey } from './entities/idempotency-key.entity.js';
import { ParseIdempotencyKeyPipe } from './pipes/parse-idempotency-key.pipe.js';

@Module({
  imports: [
    LoanModule,
    RedisModule,
    TypeOrmModule.forFeature([Partner, IdempotencyKey]),
  ],
  controllers: [PartnerController],
  providers: [
    PartnerService,
    ParsePartnerRefPipe,
    ParseIdempotencyKeyPipe,
    PartnerApiKeyGuard,
    PartnerRequestCountService,
    PartnerRequestCountInterceptor,
  ],
})
export class PartnerModule {}
