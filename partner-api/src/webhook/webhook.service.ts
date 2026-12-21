import {
  Injectable,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { isDeepStrictEqual } from 'node:util';
import {
  WebhookEvent,
  WebhookEventStatus,
} from './entities/webhook-event.entity.js';
import { DisbursementService } from '../disbursement/disbursement.service.js';
import { PartnerNotificationService } from '../partner/notifications/partner-notification.service.js';
import type { PartnerDisbursementNotification } from '../partner/notifications/interfaces/partner-notification.interface.js';
import { Loan } from '../loan/entities/loan.entity.js';
import { PaymentService } from '../repayment/payment/payment.service.js';
import { isPaymentEvent } from './interfaces/bank-webhook.interface.js';
import type { BankWebhookPayload } from './interfaces/bank-webhook.interface.js';

@Injectable()
export class WebhookService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly disbursementService: DisbursementService,
    private readonly partnerNotificationService: PartnerNotificationService,
    private readonly paymentService: PaymentService,
  ) {}

  /** Validates event-specific webhook requirements. */
  validateBankEvent(payload: BankWebhookPayload): void {
    if (isPaymentEvent(payload)) {
      const expectedStatus =
        payload.event === 'payment.received' ? 'SUCCESS' : 'FAILED';

      if (payload.data.status !== expectedStatus) {
        throw new BadRequestException('Payment event and status do not match');
      }

      return;
    }

    if (payload.event === 'disbursement.success') {
      if (!payload.data.utr?.trim()) {
        throw new BadRequestException(
          'UTR is required for successful disbursement',
        );
      }

      if (payload.data.status !== undefined) {
        throw new BadRequestException(
          'Unexpected status for successful disbursement',
        );
      }
    }

    if (payload.event === 'disbursement.failed') {
      if (payload.data.status !== 'FAILED') {
        throw new BadRequestException(
          'FAILED status is required for failed disbursement',
        );
      }

      if (payload.data.utr !== undefined) {
        throw new BadRequestException(
          'UTR is not expected for failed disbursement',
        );
      }
    }
  }

  /** Registers and processes a bank webhook atomically. */
  async receiveBankEvent(
    payload: BankWebhookPayload,
    correlationId: string | null,
  ) {
    this.validateBankEvent(payload);

    const result = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(WebhookEvent);

      const eventPayload = {
        id: payload.id,
        event: payload.event,
        data: isPaymentEvent(payload)
          ? {
              collectionId: payload.data.collectionId,
              emiId: payload.data.emiId,
              loanId: payload.data.loanId,
              amount: payload.data.amount,
              paymentMethod: payload.data.paymentMethod,
              transactionReference: payload.data.transactionReference,
              status: payload.data.status,
            }
          : {
              disbursementId: payload.data.disbursementId,
              loanId: payload.data.loanId,
              amount: payload.data.amount,
              ...(payload.data.utr !== undefined
                ? { utr: payload.data.utr }
                : {}),
              ...(payload.data.status !== undefined
                ? { status: payload.data.status }
                : {}),
            },
        createdAt: payload.createdAt,
      };

      const result = await repository
        .createQueryBuilder()
        .insert()
        .into(WebhookEvent)
        .values({
          eventId: payload.id,
          eventType: payload.event,
          payload: eventPayload,
          status: WebhookEventStatus.PENDING,
          failureReason: null,
          processedAt: null,
        })
        .orIgnore()
        .returning(['id'])
        .execute();

      const duplicate = result.raw.length === 0;

      const webhookEvent = await repository.findOne({
        where: { eventId: payload.id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!webhookEvent) {
        throw new ConflictException('Unable to register webhook event');
      }

      if (!isDeepStrictEqual(webhookEvent.payload, eventPayload)) {
        throw new ConflictException(
          'Webhook event ID already exists with a different payload',
        );
      }

      if (webhookEvent.status === WebhookEventStatus.PROCESSED) {
        return {
          response: {
            message: 'Webhook event already processed',
            eventId: payload.id,
            duplicate: true,
          },
          notification: null,
        };
      }
      let notification: PartnerDisbursementNotification | null = null;

      if (isPaymentEvent(payload)) {
        await this.paymentService.processPaymentResult(
          payload,
          manager,
          correlationId,
        );
      } else {
        const previousLoan = await manager.findOne(Loan, {
          where: { id: payload.data.loanId },
          lock: { mode: 'pessimistic_write' },
        });

        const shouldNotify = previousLoan?.status === 'DISBURSEMENT_PENDING';

        await this.disbursementService.processDisbursementResult(
          payload,
          manager,
          correlationId,
        );

        if (shouldNotify && previousLoan) {
          const isSuccess = payload.event === 'disbursement.success';

          notification = {
            id: payload.id,
            event: payload.event,
            data: {
              loanId: previousLoan.id,
              partnerLoanRef: previousLoan.partnerLoanRef,
              status: isSuccess ? 'DISBURSED' : 'DISBURSE_FAILED',
              amount: previousLoan.amount,
              utr: payload.data.utr ?? null,
            },
            createdAt: payload.createdAt,
          };
        }
      }
      webhookEvent.status = WebhookEventStatus.PROCESSED;
      webhookEvent.processedAt = new Date();
      webhookEvent.failureReason = null;

      await repository.save(webhookEvent);

      return {
        response: {
          message: 'Webhook event processed successfully',
          eventId: payload.id,
          duplicate,
        },
        notification,
      };
    });
    if (result.notification) {
      await this.partnerNotificationService.sendNotification(
        result.notification,
      );
    }

    return result.response;
  }
}
