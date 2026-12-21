import {
  Injectable,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';
import type { PipeTransform } from '@nestjs/common';
import { BankWebhookDto } from '../dto/bank-webhook.dto.js';
import { BankPaymentWebhookDto } from '../dto/bank-payment-webhook.dto.js';
import type { BankWebhookPayload } from '../interfaces/bank-webhook.interface.js';

@Injectable()
export class BankWebhookValidationPipe implements PipeTransform {
  private readonly validationPipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  /** Selects and validates the DTO based on the webhook event. */
  async transform(value: unknown): Promise<BankWebhookPayload> {
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      !('event' in value)
    ) {
      throw new BadRequestException('Invalid bank webhook payload');
    }

    switch (value.event) {
      case 'disbursement.success':
      case 'disbursement.failed':
        return this.validationPipe.transform(value, {
          type: 'body',
          metatype: BankWebhookDto,
        });

      case 'payment.received':
      case 'payment.failed':
        return this.validationPipe.transform(value, {
          type: 'body',
          metatype: BankPaymentWebhookDto,
        });

      default:
        throw new BadRequestException('Unsupported bank webhook event');
    }
  }
}
