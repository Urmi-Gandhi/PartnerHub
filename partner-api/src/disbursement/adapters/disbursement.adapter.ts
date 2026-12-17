import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import type {
  BankDisbursementRequest,
  BankDisbursementResponse,
} from '../interfaces/bank-disbursement.interface.js';
import { BankDisbursementError } from '../errors/bank-disbursement.error.js';

@Injectable()
export class DisbursementAdapter {
  private readonly logger = new Logger(DisbursementAdapter.name);
  private readonly maxRetries: number;
  /** Checks whether the connection failed before reaching the bank. */
  private isDefinitelyNotSent(error: unknown): boolean {
    return (
      isAxiosError(error) && !error.response && error.code === 'ECONNREFUSED'
    );
  }
  constructor(
    private readonly httpService: HttpService,
    configService: ConfigService,
  ) {
    this.maxRetries = configService.getOrThrow<number>('BANK_MAX_RETRIES');
  }

  /** Initiates bank disbursement with retry and failure tracking. */
  async initiateDisbursement(
    request: BankDisbursementRequest,
  ): Promise<BankDisbursementResponse> {
    let outcomeUncertain = false;

    for (let attempt = 0; ; attempt++) {
      try {
        this.logger.log(
          `Initiating disbursement ${request.disbursementId}, attempt ${attempt + 1}`,
        );

        const response = await firstValueFrom(
          this.httpService.post<BankDisbursementResponse>(
            '/disbursements',
            request,
          ),
        );

        return response.data;
      } catch (error) {
        if (!this.isDefinitelyNotSent(error)) {
          outcomeUncertain = true;
        }

        if (attempt >= this.maxRetries || !this.isRetryableError(error)) {
          this.logger.error(
            `Bank disbursement request failed: ${request.disbursementId}`,
          );

          throw new BankDisbursementError(
            outcomeUncertain
              ? 'Bank acknowledgement not confirmed'
              : 'Bank unavailable after connection attempts',
            outcomeUncertain,
          );
        }

        this.logger.warn(
          `Retrying disbursement ${request.disbursementId}, retry ${attempt + 1}`,
        );

        await this.delay(1000 * (attempt + 1));
      }
    }
  }

  /** Determines whether an HTTP failure can be retried. */
  private isRetryableError(error: unknown): boolean {
    if (!isAxiosError(error)) {
      return false;
    }

    if (error.response) {
      const status = error.response.status;

      return (
        status === 408 || status === 429 || (status >= 500 && status <= 599)
      );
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

  /** Waits before making the next retry attempt. */
  private delay(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }
}
