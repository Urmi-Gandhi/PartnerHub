import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import type { DisbursementService } from '../disbursement/disbursement.service.js';
import type { PartnerNotificationService } from '../partner/notifications/partner-notification.service.js';
import type { BankWebhookDto } from './dto/bank-webhook.dto.js';
import { Loan } from '../loan/entities/loan.entity.js';
import {
  WebhookEvent,
  WebhookEventStatus,
} from './entities/webhook-event.entity.js';
import { WebhookService } from './webhook.service.js';
import type { PaymentService } from '../repayment/payment/payment.service.js';
import type { BankPaymentEvent } from '../repayment/payment/payment.interface.js';
import { PaymentMethod } from '../repayment/enums/payment-method.enum.js';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import {
  BUSINESS_EVENT_TOPIC,
  BusinessEventType,
} from '../events/events.constants.js';
import type { PaymentAllocatedEvent } from '../events/interfaces/business-event.interface.js';

describe('WebhookService', () => {
  let service: WebhookService;
  let payload: BankWebhookDto;
  let webhookEvent: WebhookEvent;
  let loan: Loan;

  const execute = vi.fn();
  const findOne = vi.fn();
  const findLoan = vi.fn();
  const save = vi.fn();
  const processDisbursementResult = vi.fn();
  const processPaymentResult = vi.fn();
  const sendNotification = vi.fn();
  const transaction = vi.fn();
  const emitAsync = vi.fn();

  const correlationId = 'test-correlation-id';

  beforeEach(() => {
    vi.resetAllMocks();

    payload = {
      id: 'event-001',
      event: 'disbursement.success',
      data: {
        disbursementId: 'disbursement-001',
        loanId: 'loan-001',
        amount: 50000000,
        utr: 'UTR123456789',
      },
      createdAt: '2026-12-17T10:00:00.000Z',
    };

    loan = Object.assign(new Loan(), {
      id: payload.data.loanId,
      partnerId: 'partner-001',
      partnerLoanRef: 'DAY9-TEST-001',
      amount: payload.data.amount,
      status: 'DISBURSEMENT_PENDING',
    });

    webhookEvent = Object.assign(new WebhookEvent(), {
      id: 'webhook-record-001',
      eventId: payload.id,
      eventType: payload.event,
      payload: structuredClone(payload),
      status: WebhookEventStatus.PENDING,
      processedAt: null,
      failureReason: null,
    });

    const queryBuilder = {
      insert: vi.fn().mockReturnThis(),
      into: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      orIgnore: vi.fn().mockReturnThis(),
      returning: vi.fn().mockReturnThis(),
      execute,
    };

    execute.mockResolvedValue({
      raw: [{ id: webhookEvent.id }],
    });

    findOne.mockResolvedValue(webhookEvent);
    findLoan.mockResolvedValue(loan);
    sendNotification.mockResolvedValue(true);
    processPaymentResult.mockResolvedValue(undefined);
    emitAsync.mockResolvedValue([]);

    const repository = {
      createQueryBuilder: vi.fn().mockReturnValue(queryBuilder),
      findOne,
      save,
    };

    const manager = {
      getRepository: vi.fn().mockReturnValue(repository),
      findOne: findLoan,
    } as unknown as EntityManager;

    transaction.mockImplementation(
      (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback(manager),
    );

    service = new WebhookService(
      { transaction } as unknown as DataSource,
      {
        processDisbursementResult,
      } as unknown as DisbursementService,
      {
        sendNotification,
      } as unknown as PartnerNotificationService,
      {
        processPaymentResult,
      } as unknown as PaymentService,
      {
        emitAsync,
      } as unknown as EventEmitter2,
    );
  });

  it('should process a new webhook event', async () => {
    const result = await service.receiveBankEvent(payload, correlationId);

    expect(result).toEqual({
      message: 'Webhook event processed successfully',
      eventId: payload.id,
      duplicate: false,
    });

    expect(webhookEvent.status).toBe(WebhookEventStatus.PROCESSED);

    expect(webhookEvent.processedAt).toBeInstanceOf(Date);
    expect(save).toHaveBeenCalledWith(webhookEvent);
    expect(processDisbursementResult).toHaveBeenCalledTimes(1);
  });

  it('should delegate successful disbursement notification to SQS', async () => {
    await service.receiveBankEvent(payload, correlationId);

    expect(emitAsync).toHaveBeenCalledExactlyOnceWith(
      BUSINESS_EVENT_TOPIC,
      expect.objectContaining({
        type: BusinessEventType.LOAN_DISBURSED,
        partnerId: loan.partnerId,
        data: expect.objectContaining({
          loanId: loan.id,
          amount: loan.amount,
          utr: payload.data.utr,
        }),
      }),
    );

    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('should send notification only after the transaction completes', async () => {
    payload.event = 'disbursement.failed';
    delete payload.data.utr;
    payload.data.status = 'FAILED';

    webhookEvent.eventType = payload.event;
    webhookEvent.payload = structuredClone(payload);
    let transactionCompleted = false;

    const originalImplementation = transaction.getMockImplementation();

    transaction.mockImplementation(async (callback) => {
      if (!originalImplementation) {
        throw new Error('Missing transaction implementation');
      }

      const result = await originalImplementation(callback);

      transactionCompleted = true;

      return result;
    });

    sendNotification.mockImplementation(() => {
      expect(transactionCompleted).toBe(true);
      return Promise.resolve(true);
    });

    await service.receiveBankEvent(payload, correlationId);

    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it('should skip an already processed webhook', async () => {
    execute.mockResolvedValue({ raw: [] });
    webhookEvent.status = WebhookEventStatus.PROCESSED;

    const result = await service.receiveBankEvent(payload, correlationId);

    expect(result.duplicate).toBe(true);
    expect(processDisbursementResult).not.toHaveBeenCalled();
    expect(sendNotification).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('should process an existing pending webhook', async () => {
    execute.mockResolvedValue({ raw: [] });

    const result = await service.receiveBankEvent(payload, correlationId);

    expect(result.duplicate).toBe(true);
    expect(processDisbursementResult).toHaveBeenCalledTimes(1);
    expect(webhookEvent.status).toBe(WebhookEventStatus.PROCESSED);
  });

  it('should reject an existing event ID with modified content', async () => {
    execute.mockResolvedValue({ raw: [] });

    payload.data.amount = 90000000;

    await expect(
      service.receiveBankEvent(payload, correlationId),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(processDisbursementResult).not.toHaveBeenCalled();
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('should reject a successful webhook without UTR', async () => {
    delete payload.data.utr;

    await expect(
      service.receiveBankEvent(payload, correlationId),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('should reject a failed webhook without FAILED status', async () => {
    payload.event = 'disbursement.failed';
    delete payload.data.utr;

    await expect(
      service.receiveBankEvent(payload, correlationId),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('should send a failed disbursement notification', async () => {
    payload.event = 'disbursement.failed';
    delete payload.data.utr;
    payload.data.status = 'FAILED';

    webhookEvent.eventType = payload.event;
    webhookEvent.payload = structuredClone(JSON.parse(JSON.stringify(payload)));

    await service.receiveBankEvent(payload, correlationId);

    expect(sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'disbursement.failed',
        data: expect.objectContaining({
          status: 'DISBURSE_FAILED',
          utr: null,
        }),
      }),
    );
  });

  it('should not notify again for a terminal loan', async () => {
    loan.status = 'DISBURSED';

    await service.receiveBankEvent(payload, correlationId);

    expect(processDisbursementResult).toHaveBeenCalledTimes(1);
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('should not notify when disbursement processing fails', async () => {
    processDisbursementResult.mockRejectedValue(
      new Error('Disbursement processing failed'),
    );

    await expect(
      service.receiveBankEvent(payload, correlationId),
    ).rejects.toThrow('Disbursement processing failed');

    expect(save).not.toHaveBeenCalled();
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('should not notify when the transaction fails', async () => {
    transaction.mockRejectedValue(new Error('Database transaction failed'));

    await expect(
      service.receiveBankEvent(payload, correlationId),
    ).rejects.toThrow('Database transaction failed');

    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('should preserve webhook success when notification delivery fails', async () => {
    payload.event = 'disbursement.failed';
    delete payload.data.utr;
    payload.data.status = 'FAILED';

    webhookEvent.eventType = payload.event;
    webhookEvent.payload = structuredClone(payload);
    sendNotification.mockResolvedValue(false);

    const result = await service.receiveBankEvent(payload, correlationId);

    expect(result.message).toBe('Webhook event processed successfully');

    expect(webhookEvent.status).toBe(WebhookEventStatus.PROCESSED);
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  describe('payment webhooks', () => {
    let paymentPayload: BankPaymentEvent;

    beforeEach(() => {
      paymentPayload = {
        id: 'payment-event-001',
        event: 'payment.received',
        data: {
          collectionId: 'collection-001',
          emiId: 'emi-001',
          loanId: 'loan-001',
          amount: 40000,
          paymentMethod: PaymentMethod.UPI,
          transactionReference: 'UTR-PAYMENT-001',
          status: 'SUCCESS',
        },
        createdAt: '2026-12-21T10:00:00.000Z',
      };

      webhookEvent = Object.assign(new WebhookEvent(), {
        id: 'payment-webhook-record-001',
        eventId: paymentPayload.id,
        eventType: paymentPayload.event,
        payload: structuredClone(paymentPayload),
        status: WebhookEventStatus.PENDING,
        processedAt: null,
        failureReason: null,
      });

      execute.mockResolvedValue({
        raw: [{ id: webhookEvent.id }],
      });

      findOne.mockResolvedValue(webhookEvent);
    });

    it('should process a new payment webhook', async () => {
      const result = await service.receiveBankEvent(
        paymentPayload,
        correlationId,
      );

      expect(result).toEqual({
        message: 'Webhook event processed successfully',
        eventId: paymentPayload.id,
        duplicate: false,
      });

      expect(processPaymentResult).toHaveBeenCalledExactlyOnceWith(
        paymentPayload,
        expect.any(Object),
        correlationId,
        expect.any(Function),
      );

      expect(webhookEvent.status).toBe(WebhookEventStatus.PROCESSED);
      expect(webhookEvent.processedAt).toBeInstanceOf(Date);
      expect(save).toHaveBeenCalledWith(webhookEvent);

      expect(processDisbursementResult).not.toHaveBeenCalled();
      expect(sendNotification).not.toHaveBeenCalled();
    });

    it('should not process the same payment webhook twice', async () => {
      await service.receiveBankEvent(paymentPayload, correlationId);

      execute.mockResolvedValue({ raw: [] });

      const result = await service.receiveBankEvent(
        paymentPayload,
        correlationId,
      );

      expect(result).toEqual({
        message: 'Webhook event already processed',
        eventId: paymentPayload.id,
        duplicate: true,
      });

      expect(processPaymentResult).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledTimes(1);
      expect(sendNotification).not.toHaveBeenCalled();
    });

    it('should reject duplicate payment event ID with modified payload', async () => {
      await service.receiveBankEvent(paymentPayload, correlationId);

      execute.mockResolvedValue({ raw: [] });

      const modifiedPayload: BankPaymentEvent = {
        ...paymentPayload,
        data: {
          ...paymentPayload.data,
          amount: 50000,
        },
      };

      await expect(
        service.receiveBankEvent(modifiedPayload, correlationId),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(processPaymentResult).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledTimes(1);
    });

    it('should reject mismatched payment event and status', async () => {
      paymentPayload.data.status = 'FAILED';

      await expect(
        service.receiveBankEvent(paymentPayload, correlationId),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(transaction).not.toHaveBeenCalled();
      expect(processPaymentResult).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    it('should not mark webhook as processed when payment processing fails', async () => {
      processPaymentResult.mockRejectedValue(
        new ConflictException('Duplicate payment reference'),
      );

      await expect(
        service.receiveBankEvent(paymentPayload, correlationId),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(webhookEvent.status).toBe(WebhookEventStatus.PENDING);
      expect(webhookEvent.processedAt).toBeNull();
      expect(save).not.toHaveBeenCalled();
      expect(sendNotification).not.toHaveBeenCalled();
    });

    it('should process a failed payment webhook', async () => {
      paymentPayload.event = 'payment.failed';
      paymentPayload.data.status = 'FAILED';

      webhookEvent.eventType = paymentPayload.event;
      webhookEvent.payload = structuredClone(paymentPayload);

      const result = await service.receiveBankEvent(
        paymentPayload,
        correlationId,
      );

      expect(result.duplicate).toBe(false);
      expect(emitAsync).not.toHaveBeenCalled();
      expect(processPaymentResult).toHaveBeenCalledExactlyOnceWith(
        paymentPayload,
        expect.any(Object),
        correlationId,
        expect.any(Function),
      );

      expect(webhookEvent.status).toBe(WebhookEventStatus.PROCESSED);
      expect(save).toHaveBeenCalledWith(webhookEvent);
      expect(sendNotification).not.toHaveBeenCalled();
    });

    it('should publish PaymentAllocated for a newly allocated payment', async () => {
      const event: PaymentAllocatedEvent = {
        id: 'payment-allocated-payment-001',
        type: BusinessEventType.PAYMENT_ALLOCATED,
        version: 1,
        partnerId: 'partner-001',
        occurredAt: paymentPayload.createdAt,
        correlationId,
        data: {
          loanId: paymentPayload.data.loanId,
          partnerLoanRef: 'DAY9-TEST-001',
          paymentId: 'payment-001',
          emiId: paymentPayload.data.emiId,
          transactionReference: paymentPayload.data.transactionReference,
          amount: paymentPayload.data.amount,
          allocations: [
            {
              component: 'Principal',
              lenderType: 'BANK',
              amount: 32000,
            },
            {
              component: 'Principal',
              lenderType: 'NBFC',
              amount: 8000,
            },
          ],
        },
      };

      processPaymentResult.mockImplementation(
        (
          _payload: BankPaymentEvent,
          _manager: EntityManager,
          _correlationId: string,
          onAllocated: (event: PaymentAllocatedEvent) => void,
        ) => {
          onAllocated(event);

          return Promise.resolve(undefined);
        },
      );

      await service.receiveBankEvent(paymentPayload, correlationId);

      expect(emitAsync).toHaveBeenCalledExactlyOnceWith(
        BUSINESS_EVENT_TOPIC,
        event,
      );
    });

    it('should not publish when payment allocation is skipped', async () => {
      processPaymentResult.mockResolvedValue(undefined);

      await service.receiveBankEvent(paymentPayload, correlationId);

      expect(processPaymentResult).toHaveBeenCalledTimes(1);

      expect(emitAsync).not.toHaveBeenCalled();
    });

    it('should not publish an already processed payment webhook', async () => {
      execute.mockResolvedValue({ raw: [] });

      webhookEvent.status = WebhookEventStatus.PROCESSED;

      await service.receiveBankEvent(paymentPayload, correlationId);

      expect(processPaymentResult).not.toHaveBeenCalled();

      expect(emitAsync).not.toHaveBeenCalled();
    });
  });

  describe('business events', () => {
    it('should publish LoanDisbursed after successful disbursement', async () => {
      await service.receiveBankEvent(payload, correlationId);

      expect(emitAsync).toHaveBeenCalledExactlyOnceWith(BUSINESS_EVENT_TOPIC, {
        id: 'loan-disbursed-disbursement-001',
        type: BusinessEventType.LOAN_DISBURSED,
        version: 1,
        partnerId: loan.partnerId,
        occurredAt: payload.createdAt,
        correlationId,
        data: {
          loanId: loan.id,
          partnerLoanRef: loan.partnerLoanRef,
          disbursementId: payload.data.disbursementId,
          amount: loan.amount,
          utr: payload.data.utr,
        },
      });
    });

    it('should publish events only after the transaction commits', async () => {
      let transactionCompleted = false;

      const originalImplementation = transaction.getMockImplementation();

      transaction.mockImplementation(async (callback) => {
        if (!originalImplementation) {
          throw new Error('Missing transaction implementation');
        }

        const result = await originalImplementation(callback);

        transactionCompleted = true;

        return result;
      });

      emitAsync.mockImplementation(() => {
        expect(transactionCompleted).toBe(true);

        return Promise.resolve([]);
      });

      await service.receiveBankEvent(payload, correlationId);

      expect(emitAsync).toHaveBeenCalledTimes(1);
    });

    it('should not publish for an already processed webhook', async () => {
      execute.mockResolvedValue({ raw: [] });

      webhookEvent.status = WebhookEventStatus.PROCESSED;

      await service.receiveBankEvent(payload, correlationId);

      expect(emitAsync).not.toHaveBeenCalled();
    });

    it('should not publish for a terminal loan', async () => {
      loan.status = 'DISBURSED';

      await service.receiveBankEvent(payload, correlationId);

      expect(emitAsync).not.toHaveBeenCalled();
    });

    it('should not publish for failed disbursement', async () => {
      payload.event = 'disbursement.failed';

      delete payload.data.utr;

      payload.data.status = 'FAILED';

      webhookEvent.eventType = payload.event;
      webhookEvent.payload = structuredClone(
        JSON.parse(JSON.stringify(payload)),
      );

      await service.receiveBankEvent(payload, correlationId);

      expect(emitAsync).not.toHaveBeenCalled();

      expect(sendNotification).toHaveBeenCalledTimes(1);
    });

    it('should not publish when the database transaction fails', async () => {
      transaction.mockRejectedValue(new Error('Database transaction failed'));

      await expect(
        service.receiveBankEvent(payload, correlationId),
      ).rejects.toThrow('Database transaction failed');

      expect(emitAsync).not.toHaveBeenCalled();
    });

    it('should preserve webhook success when SQS publishing fails', async () => {
      emitAsync.mockRejectedValue(new Error('SQS unavailable'));

      const result = await service.receiveBankEvent(payload, correlationId);

      expect(result.duplicate).toBe(false);

      expect(webhookEvent.status).toBe(WebhookEventStatus.PROCESSED);

      expect(emitAsync).toHaveBeenCalledTimes(1);

      expect(sendNotification).not.toHaveBeenCalled();
    });
  });
});
