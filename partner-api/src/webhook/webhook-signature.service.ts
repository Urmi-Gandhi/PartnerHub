import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';

@Injectable()
export class WebhookSignatureService {
  private readonly bankWebhookSecret: string;

  constructor(configService: ConfigService) {
    this.bankWebhookSecret = configService.getOrThrow<string>(
      'BANK_WEBHOOK_SECRET',
    );
  }

  /** Verifies the bank webhook signature against the raw payload. */
  verifyBankSignature(rawBody: Buffer, receivedSignature: string): boolean {
    if (!/^[a-fA-F0-9]{64}$/.test(receivedSignature)) {
      return false;
    }

    const expectedSignature = createHmac('sha256', this.bankWebhookSecret)
      .update(rawBody)
      .digest();

    const receivedBuffer = Buffer.from(receivedSignature, 'hex');

    return timingSafeEqual(expectedSignature, receivedBuffer);
  }
}
