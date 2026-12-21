import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import { BankWebhookGuard } from './guards/bank-webhook.guard.js';
import { WebhookService } from './webhook.service.js';
import type { CorrelatedRequest } from '../common/interfaces/correlated-request.interface.js';
import { BankWebhookValidationPipe } from './pipes/bank-webhook-validation.pipe.js';
import type { BankWebhookPayload } from './interfaces/bank-webhook.interface.js';

@Controller('webhooks')
export class WebhookController {
  constructor(private readonly webhookService: WebhookService) {}

  /** Accepts and processes authenticated bank webhooks. */
  @Post('bank')
  @HttpCode(HttpStatus.OK)
  @UseGuards(BankWebhookGuard)
  receiveBankWebhook(
    @Body(BankWebhookValidationPipe)
    payload: BankWebhookPayload,
    @Req() request: CorrelatedRequest,
  ) {
    return this.webhookService.receiveBankEvent(payload, request.correlationId);
  }
}
