import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebhookEvent } from './entities/webhook-event.entity.js';
import { WebhookController } from './webhook.controller.js';
import { WebhookSignatureService } from './webhook-signature.service.js';
import { BankWebhookGuard } from './guards/bank-webhook.guard.js';
import { WebhookService } from './webhook.service.js';
import { DisbursementModule } from '../disbursement/disbursement.module.js';
import { PartnerNotificationModule } from '../partner/notifications/partner-notification.module.js';
import { RepaymentModule } from '../repayment/repayment.module.js';
import { BankWebhookValidationPipe } from './pipes/bank-webhook-validation.pipe.js';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([WebhookEvent]),
    DisbursementModule,
    PartnerNotificationModule,
    RepaymentModule,
  ],
  controllers: [WebhookController],
  providers: [
    WebhookSignatureService,
    BankWebhookGuard,
    WebhookService,
    BankWebhookValidationPipe,
  ],
})
export class WebhookModule {}
