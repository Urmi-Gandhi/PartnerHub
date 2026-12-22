import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { createHmac, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { Partner } from '../src/partner/entities/partner.entity.js';
import { Loan } from '../src/loan/entities/loan.entity.js';
import { LenderType } from '../src/loan/entities/lender-share.entity.js';
import { Emi, EmiStatus } from '../src/repayment/entities/emi.entity.js';
import {
  Collection,
  CollectionStatus,
} from '../src/repayment/entities/collection.entity.js';
import {
  Payment,
  PaymentStatus,
} from '../src/repayment/entities/payment.entity.js';
import {
  Allocation,
  AllocationComponent,
} from '../src/repayment/entities/allocation.entity.js';
import { PaymentMethod } from '../src/repayment/enums/payment-method.enum.js';
import {
  WebhookEvent,
  WebhookEventStatus,
} from '../src/webhook/entities/webhook-event.entity.js';
import { AuditLog } from '../src/audit/entities/audit-log.entity.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';
import type { BankPaymentEvent } from '../src/repayment/payment/payment.interface.js';

describe('Payment webhook idempotency (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let webhookSecret: string;
  let partnerId: string;

  let fixture: PaymentFixture;

  const eventIds = new Set<string>();

  interface PaymentFixture {
    loan: Loan;
    emi: Emi;
    collection: Collection;
  }

  /** Creates a disbursed loan with an unpaid EMI and collection. */
  async function createPaymentFixture(): Promise<PaymentFixture> {
    return dataSource.transaction(async (manager) => {
      const loan = await manager.save(
        manager.create(Loan, {
          partnerId,
          partnerLoanRef: `E2E-PAYMENT-${randomUUID()}`,
          borrowerName: 'Rahul Sharma',
          borrowerPan: 'ABCDE1234F',
          amount: 100000,
          interestRate: 12,
          tenure: 1,
          status: 'DISBURSED',
        }),
      );

      const emi = await manager.save(
        manager.create(Emi, {
          loanId: loan.id,
          installmentNumber: 1,
          dueDate: '2026-12-21',
          principalDue: 100000,
          interestDue: 10000,
          penaltyDue: 5000,
          outstandingPrincipal: 100000,
          outstandingInterest: 10000,
          outstandingPenalty: 5000,
          status: EmiStatus.PENDING,
        }),
      );

      const collection = await manager.save(
        manager.create(Collection, {
          emiId: emi.id,
          paymentMethod: PaymentMethod.UPI,
          expectedAmount: 115000,
          receivedAmount: 0,
          reference: `E2E-COLLECTION-${randomUUID()}`,
          paymentLink: null,
          status: CollectionStatus.PENDING,
        }),
      );

      return { loan, emi, collection };
    });
  }

  /** Builds a valid bank payment webhook. */
  function createPaymentEvent(
    target: PaymentFixture = fixture,
    transactionReference = `UTR-${randomUUID()}`,
  ): BankPaymentEvent {
    return {
      id: randomUUID(),
      event: 'payment.received',
      data: {
        loanId: target.loan.id,
        emiId: target.emi.id,
        collectionId: target.collection.id,
        amount: 40000,
        paymentMethod: PaymentMethod.UPI,
        transactionReference,
        status: 'SUCCESS',
      },
      createdAt: new Date().toISOString(),
    };
  }

  /** Creates a new webhook event for the same payment. */
  function createDuplicateEvent(payload: BankPaymentEvent): BankPaymentEvent {
    return {
      ...payload,
      id: randomUUID(),
    };
  }

  /** Sends a signed webhook using the actual bank endpoint. */
  function sendWebhook(payload: BankPaymentEvent) {
    eventIds.add(payload.id);

    const body = JSON.stringify(payload);

    const signature = createHmac('sha256', webhookSecret)
      .update(body)
      .digest('hex');

    return request(app.getHttpServer())
      .post('/webhooks/bank')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', signature)
      .send(body);
  }

  /** Verifies that the payment was allocated exactly once. */
  async function verifySinglePayment(
    target: PaymentFixture = fixture,
  ): Promise<void> {
    const payments = await dataSource.getRepository(Payment).findBy({
      loanId: target.loan.id,
    });

    expect(payments).toHaveLength(1);

    const payment = payments[0]!;

    expect(payment.status).toBe(PaymentStatus.SUCCESS);
    expect(payment.amount).toBe(40000);

    const allocations = await dataSource.getRepository(Allocation).findBy({
      paymentId: payment.id,
    });

    expect(allocations).toHaveLength(6);

    expect(allocations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          component: AllocationComponent.PENALTY,
          lenderType: LenderType.BANK,
          amount: 4000,
        }),
        expect.objectContaining({
          component: AllocationComponent.PENALTY,
          lenderType: LenderType.NBFC,
          amount: 1000,
        }),
        expect.objectContaining({
          component: AllocationComponent.INTEREST,
          lenderType: LenderType.BANK,
          amount: 8000,
        }),
        expect.objectContaining({
          component: AllocationComponent.INTEREST,
          lenderType: LenderType.NBFC,
          amount: 2000,
        }),
        expect.objectContaining({
          component: AllocationComponent.PRINCIPAL,
          lenderType: LenderType.BANK,
          amount: 20000,
        }),
        expect.objectContaining({
          component: AllocationComponent.PRINCIPAL,
          lenderType: LenderType.NBFC,
          amount: 5000,
        }),
      ]),
    );

    const totalAllocated = allocations.reduce(
      (total, allocation) => total + allocation.amount,
      0,
    );

    expect(totalAllocated).toBe(40000);

    const emi = await dataSource.getRepository(Emi).findOneByOrFail({
      id: target.emi.id,
    });

    expect(emi.outstandingPenalty).toBe(0);
    expect(emi.outstandingInterest).toBe(0);
    expect(emi.outstandingPrincipal).toBe(75000);
    expect(emi.status).toBe(EmiStatus.PARTIALLY_PAID);

    const collection = await dataSource
      .getRepository(Collection)
      .findOneByOrFail({
        id: target.collection.id,
      });

    expect(collection.receivedAmount).toBe(40000);
    expect(collection.status).toBe(CollectionStatus.PARTIALLY_PAID);

    const auditCount = await dataSource.getRepository(AuditLog).countBy({
      entityType: 'Payment',
      entityId: payment.id,
      action: 'PAYMENT_RECEIVED',
    });

    expect(auditCount).toBe(1);
  }

  /** Verifies that the rejected payment did not modify balances. */
  async function verifyUnpaidFixture(target: PaymentFixture): Promise<void> {
    const paymentCount = await dataSource.getRepository(Payment).countBy({
      loanId: target.loan.id,
    });

    expect(paymentCount).toBe(0);

    const emi = await dataSource.getRepository(Emi).findOneByOrFail({
      id: target.emi.id,
    });

    expect(emi.outstandingPrincipal).toBe(100000);
    expect(emi.outstandingInterest).toBe(10000);
    expect(emi.outstandingPenalty).toBe(5000);
    expect(emi.status).toBe(EmiStatus.PENDING);

    const collection = await dataSource
      .getRepository(Collection)
      .findOneByOrFail({
        id: target.collection.id,
      });

    expect(collection.receivedAmount).toBe(0);
    expect(collection.status).toBe(CollectionStatus.PENDING);
  }

  /** Verifies the number of persisted and processed webhook events. */
  async function verifyProcessedEvents(expectedCount: number): Promise<void> {
    const events: WebhookEvent[] = [];

    for (const eventId of eventIds) {
      const event = await dataSource
        .getRepository(WebhookEvent)
        .findOneBy({ eventId });

      if (event) {
        events.push(event);
      }
    }

    expect(events).toHaveLength(expectedCount);

    for (const event of events) {
      expect(event.status).toBe(WebhookEventStatus.PROCESSED);
      expect(event.processedAt).toBeInstanceOf(Date);
    }
  }

  beforeAll(async () => {
    if (process.env.DB_DATABASE !== 'partnerhub_test') {
      throw new Error('E2E tests must use the partnerhub_test database');
    }

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({
      rawBody: true,
    });

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    app.useGlobalFilters(new HttpExceptionFilter());

    await app.init();

    dataSource = app.get(DataSource);

    if (dataSource.options.database !== 'partnerhub_test') {
      throw new Error('Unexpected E2E database');
    }

    webhookSecret = app
      .get(ConfigService)
      .getOrThrow<string>('BANK_WEBHOOK_SECRET');

    const schedulerRegistry = app.get(SchedulerRegistry);

    for (const name of schedulerRegistry.getCronJobs().keys()) {
      schedulerRegistry.deleteCronJob(name);
    }
  });

  beforeEach(async () => {
    eventIds.clear();

    const partner = await dataSource.getRepository(Partner).save({
      name: `E2E Payment Partner ${randomUUID()}`,
      isActive: true,
      supportsUpi: true,
    });

    partnerId = partner.id;

    fixture = await createPaymentFixture();
  });

  afterEach(async () => {
    if (
      !dataSource ||
      dataSource.options.database !== 'partnerhub_test' ||
      !partnerId
    ) {
      return;
    }

    await dataSource.transaction(async (manager) => {
      for (const eventId of eventIds) {
        await manager.delete(WebhookEvent, { eventId });
      }

      const loans = await manager.findBy(Loan, {
        partnerId,
      });

      for (const loan of loans) {
        const payments = await manager.findBy(Payment, {
          loanId: loan.id,
        });

        for (const payment of payments) {
          await manager.delete(AuditLog, {
            entityType: 'Payment',
            entityId: payment.id,
          });

          await manager.delete(Allocation, {
            paymentId: payment.id,
          });

          await manager.delete(Payment, {
            id: payment.id,
          });
        }

        const emis = await manager.findBy(Emi, {
          loanId: loan.id,
        });

        for (const emi of emis) {
          await manager.delete(Collection, {
            emiId: emi.id,
          });

          await manager.delete(Emi, {
            id: emi.id,
          });
        }

        await manager.delete(AuditLog, {
          entityType: 'Loan',
          entityId: loan.id,
        });

        await manager.delete(Loan, {
          id: loan.id,
        });
      }

      await manager.delete(Partner, {
        id: partnerId,
      });
    });

    partnerId = '';
    eventIds.clear();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('should process a successful payment webhook', async () => {
    const payload = createPaymentEvent();

    const response = await sendWebhook(payload).expect(200);

    expect(response.body).toMatchObject({
      eventId: payload.id,
      duplicate: false,
    });

    await verifySinglePayment();
    await verifyProcessedEvents(1);
  });

  it('should not allocate twice for the same webhook event', async () => {
    const payload = createPaymentEvent();

    await sendWebhook(payload).expect(200);

    const response = await sendWebhook(payload).expect(200);

    expect(response.body).toMatchObject({
      eventId: payload.id,
      duplicate: true,
    });

    await verifySinglePayment();
    await verifyProcessedEvents(1);
  });

  it('should reject the same event ID with modified payload', async () => {
    const payload = createPaymentEvent();

    await sendWebhook(payload).expect(200);

    await sendWebhook({
      ...payload,
      data: {
        ...payload.data,
        amount: 50000,
      },
    }).expect(409);

    await verifySinglePayment();
    await verifyProcessedEvents(1);
  });

  it('should not allocate twice for different events with the same UTR', async () => {
    const payload = createPaymentEvent();

    await sendWebhook(payload).expect(200);

    await sendWebhook(createDuplicateEvent(payload)).expect(200);

    await verifySinglePayment();
    await verifyProcessedEvents(2);
  });

  it('should reject the same UTR with a different payment amount', async () => {
    const payload = createPaymentEvent();

    await sendWebhook(payload).expect(200);

    await sendWebhook({
      ...createDuplicateEvent(payload),
      data: {
        ...payload.data,
        amount: 50000,
      },
    }).expect(409);

    await verifySinglePayment();
    await verifyProcessedEvents(1);
  });

  it('should allocate only once for 10 concurrent identical webhooks', async () => {
    const payload = createPaymentEvent();

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => sendWebhook(payload).expect(200)),
    );

    const duplicateCount = responses.filter(
      (response) => (response.body as { duplicate: boolean }).duplicate,
    ).length;

    expect(duplicateCount).toBe(9);

    await verifySinglePayment();
    await verifyProcessedEvents(1);
  });

  it('should allocate only once for 10 concurrent events with the same UTR', async () => {
    const payload = createPaymentEvent();

    await Promise.all(
      Array.from({ length: 10 }, () =>
        sendWebhook(createDuplicateEvent(payload)).expect(200),
      ),
    );

    await verifySinglePayment();
    await verifyProcessedEvents(10);
  });

  it('should reject concurrent duplicate UTR across different loans', async () => {
    const secondFixture = await createPaymentFixture();
    const transactionReference = `UTR-${randomUUID()}`;

    const firstPayload = createPaymentEvent(fixture, transactionReference);

    const secondPayload = createPaymentEvent(
      secondFixture,
      transactionReference,
    );

    const [firstResponse, secondResponse] = await Promise.all([
      sendWebhook(firstPayload),
      sendWebhook(secondPayload),
    ]);

    expect(
      [firstResponse.status, secondResponse.status].sort((a, b) => a - b),
    ).toEqual([200, 409]);

    if (firstResponse.status === 200) {
      await verifySinglePayment(fixture);
      await verifyUnpaidFixture(secondFixture);
    } else {
      await verifySinglePayment(secondFixture);
      await verifyUnpaidFixture(fixture);
    }

    await verifyProcessedEvents(1);
  });
});
