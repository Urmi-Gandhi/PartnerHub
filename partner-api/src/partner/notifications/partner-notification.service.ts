import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { createHmac } from 'node:crypto';
import { firstValueFrom } from 'rxjs';
import { isAxiosError } from 'axios';
import type { PartnerDisbursementNotification } from './interfaces/partner-notification.interface.js';

@Injectable()
export class PartnerNotificationService {
  private readonly logger = new Logger(PartnerNotificationService.name);

  private readonly webhookUrl: string;
  private readonly webhookSecret: string;
  private readonly timeout: number;
  private readonly maxRetries: number;

  constructor(
    private readonly httpService: HttpService,
    configService: ConfigService,
  ) {
    this.webhookUrl = configService.getOrThrow<string>('PARTNER_WEBHOOK_URL');

    this.webhookSecret = configService.getOrThrow<string>(
      'PARTNER_WEBHOOK_SECRET',
    );

    this.timeout = configService.getOrThrow<number>(
      'PARTNER_WEBHOOK_TIMEOUT_MS',
    );

    this.maxRetries = configService.getOrThrow<number>(
      'PARTNER_WEBHOOK_MAX_RETRIES',
    );
  }

  /** Sends a signed notification with retry handling. */
  async sendNotification(
    notification: PartnerDisbursementNotification,
  ): Promise<boolean> {
    const payload = JSON.stringify(notification);
    const signature = this.generateSignature(payload);

    for (let attempt = 0; ; attempt++) {
      try {
        await firstValueFrom(
          this.httpService.post(this.webhookUrl, payload, {
            timeout: this.timeout,
            maxRedirects: 0,
            headers: {
              'Content-Type': 'application/json',
              'x-webhook-signature': signature,
            },
          }),
        );

        this.logger.log(`Partner notification delivered: ${notification.id}`);

        return true;
      } catch (error) {
        if (attempt >= this.maxRetries || !this.isRetryableError(error)) {
          this.logger.error(`Partner notification failed: ${notification.id}`);

          return false;
        }

        this.logger.warn(
          `Retrying partner notification ${notification.id}, retry ${attempt + 1}`,
        );

        await this.delay(1000 * (attempt + 1));
      }
    }
  }

  /** Generates an HMAC-SHA256 signature. */
  private generateSignature(payload: string): string {
    return createHmac('sha256', this.webhookSecret)
      .update(payload)
      .digest('hex');
  }

  /** Determines whether an HTTP failure can be retried. */
  private isRetryableError(error: unknown): boolean {
    if (!isAxiosError(error)) {
      return false;
    }

    if (error.response) {
      const status = error.response.status;

      return status === 408 || status === 429 || status >= 500;
    }

    return [
      'ECONNABORTED',
      'ECONNREFUSED',
      'ECONNRESET',
      'ETIMEDOUT',
      'EAI_AGAIN',
      'ENOTFOUND',
      'ERR_NETWORK',
    ].includes(error.code ?? '');
  }

  /** Waits before the next retry attempt. */
  private delay(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }
}
