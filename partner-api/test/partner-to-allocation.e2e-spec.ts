import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { Partner } from '../src/partner/entities/partner.entity.js';
import { Loan } from '../src/loan/entities/loan.entity.js';
import {
  LenderShare,
  LenderType,
} from '../src/loan/entities/lender-share.entity.js';
import {
  Disbursement,
  DisbursementStatus,
} from '../src/disbursement/entities/disbursement.entity.js';
import { DisbursementAdapter } from '../src/disbursement/adapters/disbursement.adapter.js';
import type { BankDisbursementRequest } from '../src/disbursement/interfaces/bank-disbursement.interface.js';
import { IdempotencyKey } from '../src/partner/entities/idempotency-key.entity.js';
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
import { CollectionService } from '../src/repayment/collection/collection.service.js';
import { PaymentMethod } from '../src/repayment/enums/payment-method.enum.js';
import {
  WebhookEvent,
  WebhookEventStatus,
} from '../src/webhook/entities/webhook-event.entity.js';
import type { BankWebhookPayload } from '../src/webhook/interfaces/bank-webhook.interface.js';
import { AuditLog } from '../src/audit/entities/audit-log.entity.js';
import { hashApiKey } from '../src/partner/utils/api-key.util.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';

describe('Partner to allocation lifecycle (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let collectionService: CollectionService;
  let webhookSecret: string;
  let partnerId: string;
  let apiKey: string;

  const eventIds = new Set<string>();

  const loanAmount = 1000000;
  const paymentAmount = 400000;

  const mockBankAdapter = {
    initiateDisbursement: vi.fn(async (input: BankDisbursementRequest) => ({
      message: 'Disbursement request received',
      data: input,
    })),
  };

  /** Sends an authenticated and signed bank webhook. */
  function sendWebhook(payload: BankWebhookPayload) {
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

  beforeAll(async () => {
    if (process.env.DB_DATABASE !== 'partnerhub_test') {
      throw new Error('E2E tests must use the partnerhub_test database');
    }

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DisbursementAdapter)
      .useValue(mockBankAdapter)
      .compile();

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

    collectionService = app.get(CollectionService);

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
    mockBankAdapter.initiateDisbursement.mockClear();

    apiKey = `ph_${randomBytes(32).toString('hex')}`;

    const partner = await dataSource.getRepository(Partner).save({
      name: `E2E Lifecycle Partner ${randomUUID()}`,
      isActive: true,
      supportsUpi: false,
      apiKeyHash: hashApiKey(apiKey),
    });

    partnerId = partner.id;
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

      await manager.delete(IdempotencyKey, { partnerId });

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
          const collections = await manager.findBy(Collection, {
            emiId: emi.id,
          });

          for (const collection of collections) {
            await manager.delete(AuditLog, {
              entityType: 'Collection',
              entityId: collection.id,
            });

            await manager.delete(Collection, {
              id: collection.id,
            });
          }

          await manager.delete(Emi, {
            id: emi.id,
          });
        }

        await manager.delete(AuditLog, {
          entityType: 'Loan',
          entityId: loan.id,
        });

        await manager.delete(Disbursement, {
          loanId: loan.id,
        });

        await manager.delete(LenderShare, {
          loanId: loan.id,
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

  it('should process a partner loan from booking to payment allocation', async () => {
    // 1. Submit a loan through the authenticated partner API.

    const partnerLoanRef = `E2E-LIFECYCLE-${randomUUID()}`;

    const loanPayload = {
      partnerId,
      partnerLoanRef,
      borrowerName: 'Test Borrower',
      borrowerPan: 'ABCDE1234F',
      amount: loanAmount,
      rate: 12,
      tenure: 1,
    };

    const loanResponse = await request(app.getHttpServer())
      .post('/partner/loans')
      .set('x-api-key', apiKey)
      .set('Idempotency-Key', randomUUID())
      .send(loanPayload)
      .expect(201);

    const loan = await dataSource.getRepository(Loan).findOneByOrFail({
      partnerId,
      partnerLoanRef,
    });

    expect(loanResponse.body).toMatchObject({
      id: loan.id,
    });

    expect(loan.status).toBe('DISBURSEMENT_PENDING');
    expect(loan.amount).toBe(loanAmount);

    const lenderShares = await dataSource.getRepository(LenderShare).findBy({
      loanId: loan.id,
    });

    expect(lenderShares).toHaveLength(2);

    // 2. Verify that disbursement was initiated.

    const disbursement = await dataSource
      .getRepository(Disbursement)
      .findOneByOrFail({
        loanId: loan.id,
      });

    expect(disbursement.status).toBe(DisbursementStatus.PENDING);
    expect(disbursement.amount).toBe(loanAmount);
    expect(disbursement.utr).toBeNull();

    expect(
      mockBankAdapter.initiateDisbursement,
    ).toHaveBeenCalledExactlyOnceWith({
      disbursementId: disbursement.id,
      loanId: loan.id,
      amount: loanAmount,
    });

    expect(
      await dataSource.getRepository(Emi).countBy({
        loanId: loan.id,
      }),
    ).toBe(0);

    // 3. Simulate a successful bank disbursement webhook.

    const disbursementEvent: BankWebhookPayload = {
      id: randomUUID(),
      event: 'disbursement.success',
      data: {
        disbursementId: disbursement.id,
        loanId: loan.id,
        amount: loanAmount,
        utr: `DISB-${randomUUID()}`,
      },
      createdAt: '2026-10-15T10:00:00.000Z',
    };

    const disbursementResponse =
      await sendWebhook(disbursementEvent).expect(200);

    expect(disbursementResponse.body).toMatchObject({
      eventId: disbursementEvent.id,
      duplicate: false,
    });

    const disbursedLoan = await dataSource.getRepository(Loan).findOneByOrFail({
      id: loan.id,
    });

    expect(disbursedLoan.status).toBe('DISBURSED');

    const completedDisbursement = await dataSource
      .getRepository(Disbursement)
      .findOneByOrFail({
        id: disbursement.id,
      });

    expect(completedDisbursement.status).toBe(DisbursementStatus.SUCCESS);

    expect(completedDisbursement.utr).toBe(disbursementEvent.data.utr);

    expect(completedDisbursement.disbursedAt).toEqual(
      new Date(disbursementEvent.createdAt),
    );

    // 4. Verify the automatically generated EMI schedule.

    const emis = await dataSource.getRepository(Emi).findBy({
      loanId: loan.id,
    });

    expect(emis).toHaveLength(1);

    const emi = emis[0]!;

    expect(emi).toMatchObject({
      installmentNumber: 1,
      dueDate: '2026-11-15',
      principalDue: 1000000,
      interestDue: 10000,
      penaltyDue: 0,
      outstandingPrincipal: 1000000,
      outstandingInterest: 10000,
      outstandingPenalty: 0,
      status: EmiStatus.PENDING,
    });

    // Verify that replaying disbursement does not create another EMI.

    const duplicateDisbursement =
      await sendWebhook(disbursementEvent).expect(200);

    expect(duplicateDisbursement.body).toMatchObject({
      duplicate: true,
    });

    expect(
      await dataSource.getRepository(Emi).countBy({
        loanId: loan.id,
      }),
    ).toBe(1);

    // 5. Generate a collection using the real collection service.

    const collection = await collectionService.createCollection(
      emi.id,
      new Date('2026-11-15T12:00:00.000Z'),
    );

    expect(collection).toMatchObject({
      emiId: emi.id,
      paymentMethod: PaymentMethod.AUTO_NEFT,
      expectedAmount: 1010000,
      receivedAmount: 0,
      paymentLink: null,
      status: CollectionStatus.PENDING,
    });

    // 6. Simulate a successful repayment webhook.

    const paymentEvent: BankWebhookPayload = {
      id: randomUUID(),
      event: 'payment.received',
      data: {
        loanId: loan.id,
        emiId: emi.id,
        collectionId: collection.id,
        amount: paymentAmount,
        paymentMethod: PaymentMethod.AUTO_NEFT,
        transactionReference: `NEFT-${randomUUID()}`,
        status: 'SUCCESS',
      },
      createdAt: '2026-11-15T12:30:00.000Z',
    };

    const paymentResponse = await sendWebhook(paymentEvent).expect(200);

    expect(paymentResponse.body).toMatchObject({
      eventId: paymentEvent.id,
      duplicate: false,
    });

    // 7. Replay the payment webhook to verify idempotency.

    const duplicatePayment = await sendWebhook(paymentEvent).expect(200);

    expect(duplicatePayment.body).toMatchObject({
      duplicate: true,
    });

    const payments = await dataSource.getRepository(Payment).findBy({
      loanId: loan.id,
    });

    expect(payments).toHaveLength(1);

    const payment = payments[0]!;

    expect(payment).toMatchObject({
      amount: paymentAmount,
      status: PaymentStatus.SUCCESS,
      paymentMethod: PaymentMethod.AUTO_NEFT,
      transactionReference: paymentEvent.data.transactionReference,
    });

    // 8. Verify actual allocation records in PostgreSQL.

    const allocations = await dataSource.getRepository(Allocation).findBy({
      paymentId: payment.id,
    });

    expect(allocations).toHaveLength(4);

    expect(allocations).toEqual(
      expect.arrayContaining([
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
          amount: 312000,
        }),
        expect.objectContaining({
          component: AllocationComponent.PRINCIPAL,
          lenderType: LenderType.NBFC,
          amount: 78000,
        }),
      ]),
    );

    const totalAllocated = allocations.reduce(
      (total, allocation) => total + allocation.amount,
      0,
    );

    const bankTotal = allocations
      .filter((allocation) => allocation.lenderType === LenderType.BANK)
      .reduce((total, allocation) => total + allocation.amount, 0);

    const nbfcTotal = allocations
      .filter((allocation) => allocation.lenderType === LenderType.NBFC)
      .reduce((total, allocation) => total + allocation.amount, 0);

    expect(totalAllocated).toBe(paymentAmount);
    expect(bankTotal).toBe(320000);
    expect(nbfcTotal).toBe(80000);

    // 9. Verify updated EMI and collection balances.

    const updatedEmi = await dataSource.getRepository(Emi).findOneByOrFail({
      id: emi.id,
    });

    expect(updatedEmi).toMatchObject({
      outstandingPenalty: 0,
      outstandingInterest: 0,
      outstandingPrincipal: 610000,
      status: EmiStatus.PARTIALLY_PAID,
    });

    const updatedCollection = await dataSource
      .getRepository(Collection)
      .findOneByOrFail({
        id: collection.id,
      });

    expect(updatedCollection).toMatchObject({
      expectedAmount: 1010000,
      receivedAmount: paymentAmount,
      status: CollectionStatus.PARTIALLY_PAID,
    });

    // 10. Verify persisted webhook events and payment audit log.

    for (const eventId of eventIds) {
      const webhookEvent = await dataSource
        .getRepository(WebhookEvent)
        .findOneByOrFail({
          eventId,
        });

      expect(webhookEvent.status).toBe(WebhookEventStatus.PROCESSED);

      expect(webhookEvent.processedAt).toBeInstanceOf(Date);
    }

    expect(eventIds.size).toBe(2);

    const paymentAuditCount = await dataSource.getRepository(AuditLog).countBy({
      entityType: 'Payment',
      entityId: payment.id,
      action: 'PAYMENT_RECEIVED',
    });

    expect(paymentAuditCount).toBe(1);
  });
});
