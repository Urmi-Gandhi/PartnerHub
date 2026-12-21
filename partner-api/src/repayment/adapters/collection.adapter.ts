import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { isAxiosError } from 'axios';
import type {
  UpiCollectionRequest,
  UpiCollectionResponse,
} from '../collection/collection.interface.js';

@Injectable()
export class CollectionAdapter {
  private readonly logger = new Logger(CollectionAdapter.name);
  private readonly maxRetries: number;

  constructor(
    private readonly httpService: HttpService,
    configService: ConfigService,
  ) {
    this.maxRetries = configService.getOrThrow<number>('BANK_MAX_RETRIES');
  }

  /** Requests a mock UPI payment link from the bank. */
  async createUpiCollection(
    request: UpiCollectionRequest,
  ): Promise<UpiCollectionResponse> {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await firstValueFrom(
          this.httpService.post<UpiCollectionResponse>(
            '/upi/collect-links',
            request,
          ),
        );

        const data = response.data?.data;

        if (
          !data ||
          data.collectionId !== request.collectionId ||
          data.reference !== request.reference ||
          typeof data.paymentLink !== 'string' ||
          !data.paymentLink.startsWith('upi://pay?')
        ) {
          throw new Error('Invalid bank collection response');
        }

        return response.data;
      } catch (error) {
        if (attempt >= this.maxRetries || !this.isRetryableError(error)) {
          this.logger.error(
            `Unable to generate UPI link: ${request.collectionId}`,
          );

          throw new ServiceUnavailableException(
            'Unable to generate UPI payment link',
          );
        }

        this.logger.warn(`Retrying UPI collection: ${request.collectionId}`);

        await this.delay(1000 * (attempt + 1));
      }
    }
  }

  /** Determines whether a bank request can be retried. */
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

  /** Waits before retrying a bank request. */
  private delay(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }
}
