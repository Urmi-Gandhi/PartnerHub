import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { access, rm } from 'node:fs/promises';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { User } from '../src/user/entities/user.entity.js';
import { UserRole } from '../src/user/enums/user-role.enum.js';
import { hashPassword } from '../src/user/utils/password.util.js';
import { Partner } from '../src/partner/entities/partner.entity.js';
import { Loan } from '../src/loan/entities/loan.entity.js';
import {
  Payment,
  PaymentStatus,
} from '../src/repayment/entities/payment.entity.js';
import { PaymentMethod } from '../src/repayment/enums/payment-method.enum.js';
import { ReconciliationBatch } from '../src/finance/entities/reconciliation-batch.entity.js';
import { ReconciliationRecord } from '../src/finance/entities/reconciliation-record.entity.js';
import {
  ReconciliationBatchStatus,
  ReconciliationRecordStatus,
  ReconciliationMismatchReason,
  ReconciliationReviewStatus,
} from '../src/finance/reconciliation/reconciliation.enums.js';
import {
  RECONCILIATION_QUEUE,
  RECONCILIATION_REVIEW_QUEUE,
} from '../src/finance/queues/finance-queue.constants.js';
import { ReconciliationService } from '../src/finance/reconciliation/reconciliation.service.js';
import type {
  ReconciliationJobData,
  ReconciliationJobResult,
  ReconciliationReviewJobData,
} from '../src/finance/reconciliation/reconciliation.interface.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';

describe('Bank statement reconciliation (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let reconciliationService: ReconciliationService;

  let reconciliationQueue: Queue<
    ReconciliationJobData,
    ReconciliationJobResult
  >;

  let reviewQueue: Queue<ReconciliationReviewJobData>;

  let financeToken: string;
  let opsToken: string;
  let partnerId: string;
  let loanId: string;

  let successfulPayment: Payment;
  let failedPayment: Payment;

  const userIds: string[] = [];
  const batchIds = new Set<string>();

  const uploadUrl = '/finance/reconciliation/upload';

  /** Creates a test user and authenticates using the login API. */
  async function createAuthenticatedUser(role: UserRole): Promise<string> {
    const password = 'PartnerHubTest@123';
    const email = `${randomUUID()}@example.com`;

    const user = await dataSource.getRepository(User).save({
      name: `E2E ${role} User`,
      email,
      passwordHash: await hashPassword(password),
      role,
      isActive: true,
    });

    userIds.push(user.id);

    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);

    const body = response.body as {
      accessToken: string;
    };

    expect(body.accessToken).toBeTruthy();

    return body.accessToken;
  }

  /** Creates an isolated payment fixture for reconciliation. */
  async function createPayment(
    status: PaymentStatus,
    amount: number,
  ): Promise<Payment> {
    return dataSource.getRepository(Payment).save({
      loanId,
      emiId: null,
      collectionId: null,
      amount,
      paymentMethod: PaymentMethod.AUTO_NEFT,
      transactionReference: `E2E-NEFT-${randomUUID()}`,
      status,
      failureReason:
        status === PaymentStatus.FAILED ? 'Test payment failure' : null,
      paidAt: status === PaymentStatus.SUCCESS ? new Date() : null,
    });
  }

  /** Uploads a CSV through the actual multipart endpoint. */
  async function uploadStatement(content: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post(uploadUrl)
      .set('Authorization', `Bearer ${financeToken}`)
      .attach('file', Buffer.from(content), {
        filename: 'statement.csv',
        contentType: 'text/csv',
      })
      .expect(202);

    const body = response.body as {
      batchId: string;
      jobId: string;
      status: ReconciliationBatchStatus;
    };

    batchIds.add(body.batchId);

    expect(body.jobId).toBe(`reconciliation-${body.batchId}`);

    expect(body.status).toBe(ReconciliationBatchStatus.PENDING);

    return body.batchId;
  }

  /** Waits until the actual BullMQ job reaches a terminal state. */
  async function waitForJob(
    batchId: string,
    expectedState: 'completed' | 'failed' = 'completed',
    timeoutMs = 20000,
  ): Promise<void> {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      const job = await reconciliationQueue.getJob(`reconciliation-${batchId}`);

      if (job) {
        const state = await job.getState();

        if (state === expectedState) {
          return;
        }

        if (state === 'failed' || state === 'completed') {
          throw new Error(
            `Unexpected job state: ${state}. ` + `Reason: ${job.failedReason}`,
          );
        }
      }

      await delay(100);
    }

    throw new Error(`Reconciliation job timed out: ${batchId}`);
  }

  /** Retrieves persisted reconciliation records in CSV order. */
  async function getRecords(batchId: string): Promise<ReconciliationRecord[]> {
    return dataSource.getRepository(ReconciliationRecord).find({
      where: { batchId },
      order: { rowNumber: 'ASC' },
    });
  }

  /** Creates a completed batch containing reconciliation exceptions. */
  async function createReviewBatch() {
    const csv = [
      'utr,amount',
      `${successfulPayment.transactionReference},400.00`,
      `${successfulPayment.transactionReference},400.00`,
      `UNKNOWN-${randomUUID()},100.00`,
      'INVALID-UTR,abc',
    ].join('\n');

    const batchId = await uploadStatement(csv);

    await waitForJob(batchId);

    const records = await getRecords(batchId);

    return {
      batchId,
      matchedRecord: records[0],
      duplicateRecord: records[1],
      unmatchedRecord: records[2],
      invalidRecord: records[3],
    };
  }

  /** Builds the endpoint for resolving a reconciliation record. */
  function getResolveUrl(batchId: string, recordId: string): string {
    return `/finance/reconciliation/${batchId}/records/${recordId}/resolve`;
  }

  beforeAll(async () => {
    if (
      process.env.DB_DATABASE !== 'partnerhub_test' ||
      process.env.NODE_ENV !== 'test'
    ) {
      throw new Error('E2E tests require the isolated test environment');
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

    reconciliationService = app.get(ReconciliationService);

    reconciliationQueue = app.get(getQueueToken(RECONCILIATION_QUEUE));

    reviewQueue = app.get(getQueueToken(RECONCILIATION_REVIEW_QUEUE));

    if (
      reconciliationQueue.opts.prefix !== 'partnerhub-test' ||
      reviewQueue.opts.prefix !== 'partnerhub-test'
    ) {
      throw new Error('Unexpected E2E Redis prefix');
    }

    const schedulerRegistry = app.get(SchedulerRegistry);

    for (const name of schedulerRegistry.getCronJobs().keys()) {
      schedulerRegistry.deleteCronJob(name);
    }

    financeToken = await createAuthenticatedUser(UserRole.FINANCE);

    opsToken = await createAuthenticatedUser(UserRole.OPS);

    const partner = await dataSource.getRepository(Partner).save({
      name: `E2E Reconciliation ${randomUUID()}`,
      isActive: true,
      supportsUpi: true,
    });

    partnerId = partner.id;

    const loan = await dataSource.getRepository(Loan).save({
      partnerId,
      partnerLoanRef: `E2E-RECON-${randomUUID()}`,
      borrowerName: 'Rahul Sharma',
      borrowerPan: 'ABCDE1234F',
      amount: 100000,
      interestRate: 12,
      tenure: 1,
      status: 'DISBURSED',
    });

    loanId = loan.id;

    successfulPayment = await createPayment(PaymentStatus.SUCCESS, 40000);

    failedPayment = await createPayment(PaymentStatus.FAILED, 50000);
  });

  afterEach(async () => {
    vi.restoreAllMocks();

    if (!dataSource || dataSource.options.database !== 'partnerhub_test') {
      return;
    }

    for (const batchId of batchIds) {
      const job = await reconciliationQueue.getJob(`reconciliation-${batchId}`);

      if (job) {
        // Prevent cleanup while a worker is still processing.
        const deadline = Date.now() + 20000;

        let state = await job.getState();

        while (state === 'active' && Date.now() < deadline) {
          await delay(100);
          state = await job.getState();
        }

        if (state === 'active') {
          throw new Error('Cannot clean up an active reconciliation job');
        }

        await job.remove();

        await rm(job.data.filePath, {
          force: true,
        });
      }

      const repository = dataSource.getRepository(ReconciliationRecord);

      const pageSize = 500;
      let offset = 0;

      while (true) {
        const records = await repository.find({
          where: { batchId },
          order: { rowNumber: 'ASC' },
          skip: offset,
          take: pageSize,
        });

        if (records.length === 0) {
          break;
        }

        await Promise.all(
          records.map(async (record) => {
            await reviewQueue.remove(`review-${record.id}`);
          }),
        );

        offset += records.length;
      }

      // Associated reconciliation records are cascade deleted.
      await dataSource
        .getRepository(ReconciliationBatch)
        .delete({ id: batchId });
    }

    batchIds.clear();
  }, 240000);

  afterAll(async () => {
    try {
      if (dataSource && dataSource.options.database === 'partnerhub_test') {
        await dataSource.transaction(async (manager) => {
          if (loanId) {
            await manager.delete(Payment, { loanId });

            await manager.delete(Loan, {
              id: loanId,
            });
          }

          if (partnerId) {
            await manager.delete(Partner, {
              id: partnerId,
            });
          }

          for (const id of userIds) {
            await manager.delete(User, { id });
          }
        });
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  });

  it('uploads, reconciles and persists all matching outcomes', async () => {
    const csv = [
      'utr,amount',
      `${successfulPayment.transactionReference},400.00`,
      `${successfulPayment.transactionReference},400.00`,
      `${failedPayment.transactionReference},500.00`,
      `UNKNOWN-${randomUUID()},100.00`,
      'INVALID-UTR,abc',
    ].join('\n');

    const batchId = await uploadStatement(csv);

    await waitForJob(batchId);

    const batch = await dataSource
      .getRepository(ReconciliationBatch)
      .findOneByOrFail({ id: batchId });

    expect(batch).toMatchObject({
      status: ReconciliationBatchStatus.COMPLETED,
      totalRows: 5,
      matchedRows: 1,
      unmatchedRows: 3,
      invalidRows: 1,
      failureReason: null,
    });

    const records = await getRecords(batchId);

    expect(records).toHaveLength(5);

    expect(records[0]).toMatchObject({
      rowNumber: 1,
      paymentId: successfulPayment.id,
      amount: 40000,
      status: ReconciliationRecordStatus.MATCHED,
      mismatchReason: null,
    });

    expect(records[1]).toMatchObject({
      rowNumber: 2,
      status: ReconciliationRecordStatus.UNMATCHED,
      mismatchReason: ReconciliationMismatchReason.DUPLICATE_UTR,
    });

    expect(records[2]).toMatchObject({
      rowNumber: 3,
      mismatchReason: ReconciliationMismatchReason.PAYMENT_NOT_SUCCESSFUL,
    });

    expect(records[3]).toMatchObject({
      rowNumber: 4,
      mismatchReason: ReconciliationMismatchReason.PAYMENT_NOT_FOUND,
    });

    expect(records[4]).toMatchObject({
      rowNumber: 5,
      status: ReconciliationRecordStatus.INVALID,
      mismatchReason: ReconciliationMismatchReason.INVALID_ROW,
      amount: null,
    });

    // Verify actual Redis review jobs.
    for (const record of records) {
      const job = await reviewQueue.getJob(`review-${record.id}`);

      if (record.status === ReconciliationRecordStatus.MATCHED) {
        expect(job).toBeUndefined();
      } else {
        expect(job?.data).toEqual({
          batchId,
          recordId: record.id,
        });

        expect(await job?.getState()).toBe('waiting');
      }
    }

    // Verify uploaded file cleanup.
    const job = await reconciliationQueue.getJob(`reconciliation-${batchId}`);

    expect(job).toBeDefined();

    await expect(access(job!.data.filePath)).rejects.toThrow();

    // Verify batch status endpoint.
    const response = await request(app.getHttpServer())
      .get(`/finance/reconciliation/${batchId}`)
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(200);

    expect(response.body).toMatchObject({
      status: ReconciliationBatchStatus.COMPLETED,
      totalRows: 5,
    });
  });

  it('detects an amount mismatch', async () => {
    const batchId = await uploadStatement(
      `utr,amount\n${successfulPayment.transactionReference},399.99\n`,
    );

    await waitForJob(batchId);

    const records = await getRecords(batchId);

    expect(records).toHaveLength(1);

    expect(records[0]).toMatchObject({
      amount: 39999,
      paymentId: null,
      status: ReconciliationRecordStatus.UNMATCHED,
      mismatchReason: ReconciliationMismatchReason.AMOUNT_MISMATCH,
    });
  });

  it('returns paginated review records', async () => {
    const csv = [
      'utr,amount',
      `UNKNOWN-${randomUUID()},100`,
      `UNKNOWN-${randomUUID()},200`,
      `UNKNOWN-${randomUUID()},300`,
    ].join('\n');

    const batchId = await uploadStatement(csv);

    await waitForJob(batchId);

    const response = await request(app.getHttpServer())
      .get(`/finance/reconciliation/${batchId}/review?page=2&limit=2`)
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(200);

    expect(response.body).toMatchObject({
      total: 3,
      page: 2,
      limit: 2,
      totalPages: 2,
      records: [
        expect.objectContaining({
          rowNumber: 3,
        }),
      ],
    });
  });

  it('rejects a missing CSV file', async () => {
    await request(app.getHttpServer())
      .post(uploadUrl)
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(400);
  });

  it('rejects a non-CSV file', async () => {
    await request(app.getHttpServer())
      .post(uploadUrl)
      .set('Authorization', `Bearer ${financeToken}`)
      .attach('file', Buffer.from('invalid file'), {
        filename: 'statement.txt',
        contentType: 'text/plain',
      })
      .expect(400);
  });

  it('rejects an empty CSV file', async () => {
    await request(app.getHttpServer())
      .post(uploadUrl)
      .set('Authorization', `Bearer ${financeToken}`)
      .attach('file', Buffer.alloc(0), {
        filename: 'empty.csv',
        contentType: 'text/csv',
      })
      .expect(400);
  });

  it('rejects unauthenticated uploads', async () => {
    await request(app.getHttpServer())
      .post(uploadUrl)
      .attach('file', Buffer.from('utr,amount\n'), {
        filename: 'statement.csv',
        contentType: 'text/csv',
      })
      .expect(401);
  });

  it('rejects uploads from OPS users', async () => {
    await request(app.getHttpServer())
      .post(uploadUrl)
      .set('Authorization', `Bearer ${opsToken}`)
      .attach('file', Buffer.from('utr,amount\n'), {
        filename: 'statement.csv',
        contentType: 'text/csv',
      })
      .expect(403);
  });

  it('rejects invalid pagination parameters', async () => {
    await request(app.getHttpServer())
      .get(`/finance/reconciliation/${randomUUID()}/review?page=0&limit=101`)
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(400);
  });

  it('retries a failed job without duplicating persisted records', async () => {
    const originalReconcileRow = reconciliationService.reconcileRow.bind(
      reconciliationService,
    );

    let failureInjected = false;

    const reconcileRowSpy = vi
      .spyOn(reconciliationService, 'reconcileRow')
      .mockImplementation(async (batchId, row, rowNumber) => {
        if (rowNumber === 2 && !failureInjected) {
          failureInjected = true;

          throw new Error('Simulated temporary database failure');
        }

        return originalReconcileRow(batchId, row, rowNumber);
      });

    const csv = [
      'utr,amount',
      `UNKNOWN-${randomUUID()},100`,
      `${successfulPayment.transactionReference},400`,
      `UNKNOWN-${randomUUID()},300`,
    ].join('\n');

    const batchId = await uploadStatement(csv);

    await waitForJob(batchId);

    const job = await reconciliationQueue.getJob(`reconciliation-${batchId}`);

    expect(failureInjected).toBe(true);
    expect(job?.attemptsMade).toBe(2);

    const records = await getRecords(batchId);

    expect(records).toHaveLength(3);

    expect(records.map((record) => record.rowNumber)).toEqual([1, 2, 3]);

    expect(reconcileRowSpy).toHaveBeenCalledTimes(5);

    const batch = await dataSource
      .getRepository(ReconciliationBatch)
      .findOneByOrFail({ id: batchId });

    expect(batch).toMatchObject({
      status: ReconciliationBatchStatus.COMPLETED,
      totalRows: 3,
      matchedRows: 1,
      unmatchedRows: 2,
      invalidRows: 0,
      failureReason: null,
    });

    const reviewJobs = [];

    for (const record of records) {
      const reviewJob = await reviewQueue.getJob(`review-${record.id}`);

      if (reviewJob) {
        reviewJobs.push(reviewJob);
      }
    }

    expect(reviewJobs).toHaveLength(2);
  });

  describe('manual reconciliation resolution', () => {
    const resolutionNote = 'Duplicate statement entry verified by finance.';

    it('resolves an unmatched record and removes its Redis review job', async () => {
      const { batchId, duplicateRecord } = await createReviewBatch();

      const paymentBefore = await dataSource
        .getRepository(Payment)
        .findOneByOrFail({
          id: successfulPayment.id,
        });

      const batchBefore = await dataSource
        .getRepository(ReconciliationBatch)
        .findOneByOrFail({ id: batchId });

      expect(
        await reviewQueue.getJob(`review-${duplicateRecord.id}`),
      ).toBeDefined();

      const response = await request(app.getHttpServer())
        .patch(getResolveUrl(batchId, duplicateRecord.id))
        .set('Authorization', `Bearer ${financeToken}`)
        .send({ resolutionNote })
        .expect(200);

      expect(response.body).toMatchObject({
        message: 'Reconciliation record resolved successfully',
        record: {
          id: duplicateRecord.id,
          status: ReconciliationRecordStatus.UNMATCHED,
          mismatchReason: ReconciliationMismatchReason.DUPLICATE_UTR,
          reviewStatus: ReconciliationReviewStatus.RESOLVED,
          resolutionNote,
          resolvedBy: userIds[0],
          resolvedAt: expect.any(String),
        },
      });

      const persistedRecord = await dataSource
        .getRepository(ReconciliationRecord)
        .findOneByOrFail({
          id: duplicateRecord.id,
        });

      expect(persistedRecord).toMatchObject({
        reviewStatus: ReconciliationReviewStatus.RESOLVED,
        resolutionNote,
        resolvedBy: userIds[0],
        resolvedAt: expect.any(Date),
        paymentId: null,
        amount: duplicateRecord.amount,
        status: duplicateRecord.status,
        mismatchReason: duplicateRecord.mismatchReason,
      });

      expect(
        await reviewQueue.getJob(`review-${duplicateRecord.id}`),
      ).toBeUndefined();

      const paymentAfter = await dataSource
        .getRepository(Payment)
        .findOneByOrFail({
          id: successfulPayment.id,
        });

      const batchAfter = await dataSource
        .getRepository(ReconciliationBatch)
        .findOneByOrFail({ id: batchId });

      expect(paymentAfter).toEqual(paymentBefore);
      expect(batchAfter).toEqual(batchBefore);
    });

    it('filters pending and resolved review records', async () => {
      const { batchId, duplicateRecord } = await createReviewBatch();

      await request(app.getHttpServer())
        .patch(getResolveUrl(batchId, duplicateRecord.id))
        .set('Authorization', `Bearer ${financeToken}`)
        .send({ resolutionNote })
        .expect(200);

      const pendingResponse = await request(app.getHttpServer())
        .get(`/finance/reconciliation/${batchId}/review?reviewStatus=Pending`)
        .set('Authorization', `Bearer ${financeToken}`)
        .expect(200);

      expect(pendingResponse.body).toMatchObject({
        total: 2,
        records: [
          expect.objectContaining({
            reviewStatus: ReconciliationReviewStatus.PENDING,
          }),
          expect.objectContaining({
            reviewStatus: ReconciliationReviewStatus.PENDING,
          }),
        ],
      });

      const resolvedResponse = await request(app.getHttpServer())
        .get(`/finance/reconciliation/${batchId}/review?reviewStatus=Resolved`)
        .set('Authorization', `Bearer ${financeToken}`)
        .expect(200);

      expect(resolvedResponse.body).toMatchObject({
        total: 1,
        records: [
          expect.objectContaining({
            id: duplicateRecord.id,
            reviewStatus: ReconciliationReviewStatus.RESOLVED,
          }),
        ],
      });
    });

    it('resolves an invalid record without modifying its original result', async () => {
      const { batchId, invalidRecord } = await createReviewBatch();

      const response = await request(app.getHttpServer())
        .patch(getResolveUrl(batchId, invalidRecord.id))
        .set('Authorization', `Bearer ${financeToken}`)
        .send({
          resolutionNote: 'Invalid statement row confirmed by finance.',
        })
        .expect(200);

      expect(response.body).toMatchObject({
        record: {
          status: ReconciliationRecordStatus.INVALID,
          mismatchReason: ReconciliationMismatchReason.INVALID_ROW,
          amount: null,
          paymentId: null,
          reviewStatus: ReconciliationReviewStatus.RESOLVED,
        },
      });

      expect(
        await reviewQueue.getJob(`review-${invalidRecord.id}`),
      ).toBeUndefined();
    });

    it('rejects resolution of a matched record', async () => {
      const { batchId, matchedRecord } = await createReviewBatch();

      await request(app.getHttpServer())
        .patch(getResolveUrl(batchId, matchedRecord.id))
        .set('Authorization', `Bearer ${financeToken}`)
        .send({ resolutionNote })
        .expect(400);
    });

    it('rejects repeated resolution of the same record', async () => {
      const { batchId, duplicateRecord } = await createReviewBatch();

      const url = getResolveUrl(batchId, duplicateRecord.id);

      await request(app.getHttpServer())
        .patch(url)
        .set('Authorization', `Bearer ${financeToken}`)
        .send({ resolutionNote })
        .expect(200);

      await request(app.getHttpServer())
        .patch(url)
        .set('Authorization', `Bearer ${financeToken}`)
        .send({
          resolutionNote: 'Attempt to overwrite resolution.',
        })
        .expect(409);

      const record = await dataSource
        .getRepository(ReconciliationRecord)
        .findOneByOrFail({
          id: duplicateRecord.id,
        });

      expect(record.resolutionNote).toBe(resolutionNote);
    });

    it('allows only one concurrent resolution', async () => {
      const { batchId, duplicateRecord } = await createReviewBatch();

      const url = getResolveUrl(batchId, duplicateRecord.id);

      const responses = await Promise.all(
        Array.from({ length: 5 }, (_, index) =>
          request(app.getHttpServer())
            .patch(url)
            .set('Authorization', `Bearer ${financeToken}`)
            .send({
              resolutionNote: `Concurrent resolution ${index}`,
            }),
        ),
      );

      expect(
        responses.filter((response) => response.status === 200),
      ).toHaveLength(1);

      expect(
        responses.filter((response) => response.status === 409),
      ).toHaveLength(4);

      const record = await dataSource
        .getRepository(ReconciliationRecord)
        .findOneByOrFail({
          id: duplicateRecord.id,
        });

      expect(record.reviewStatus).toBe(ReconciliationReviewStatus.RESOLVED);

      expect(
        await reviewQueue.getJob(`review-${duplicateRecord.id}`),
      ).toBeUndefined();
    });

    it('rejects resolution of an unknown record', async () => {
      const { batchId } = await createReviewBatch();

      await request(app.getHttpServer())
        .patch(getResolveUrl(batchId, randomUUID()))
        .set('Authorization', `Bearer ${financeToken}`)
        .send({ resolutionNote })
        .expect(404);
    });

    it('rejects resolution before batch completion', async () => {
      const batch = await reconciliationService.createBatch(
        'pending-statement.csv',
      );

      batchIds.add(batch.id);

      await request(app.getHttpServer())
        .patch(getResolveUrl(batch.id, randomUUID()))
        .set('Authorization', `Bearer ${financeToken}`)
        .send({ resolutionNote })
        .expect(409);
    });

    it.each([
      {},
      { resolutionNote: '' },
      { resolutionNote: '   ' },
      { resolutionNote: 'abc' },
      { resolutionNote: 12345 },
      { resolutionNote: 'A'.repeat(1001) },
    ])('rejects invalid resolution input', async (input) => {
      await request(app.getHttpServer())
        .patch(getResolveUrl(randomUUID(), randomUUID()))
        .set('Authorization', `Bearer ${financeToken}`)
        .send(input)
        .expect(400);
    });

    it('rejects an invalid review status filter', async () => {
      await request(app.getHttpServer())
        .get(
          `/finance/reconciliation/${randomUUID()}/review?reviewStatus=Unknown`,
        )
        .set('Authorization', `Bearer ${financeToken}`)
        .expect(400);
    });

    it('rejects unauthenticated resolution requests', async () => {
      await request(app.getHttpServer())
        .patch(getResolveUrl(randomUUID(), randomUUID()))
        .send({ resolutionNote })
        .expect(401);
    });

    it('rejects resolution requests from OPS users', async () => {
      await request(app.getHttpServer())
        .patch(getResolveUrl(randomUUID(), randomUUID()))
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ resolutionNote })
        .expect(403);
    });
  });

  it('reconciles a 10000-row bank statement', async () => {
    const totalRows = 10000;

    const lines = ['utr,amount'];

    lines.push(`${successfulPayment.transactionReference},400.00`);

    for (let index = 1; index < totalRows; index++) {
      lines.push(`UNKNOWN-${randomUUID()},100.00`);
    }

    const csv = lines.join('\n');

    const startTime = performance.now();

    const batchId = await uploadStatement(csv);

    await waitForJob(batchId, 'completed', 180000);

    const duration = performance.now() - startTime;

    const batch = await dataSource
      .getRepository(ReconciliationBatch)
      .findOneByOrFail({ id: batchId });

    expect(batch).toMatchObject({
      status: ReconciliationBatchStatus.COMPLETED,
      totalRows: 10000,
      matchedRows: 1,
      unmatchedRows: 9999,
      invalidRows: 0,
      failureReason: null,
    });

    const recordRepository = dataSource.getRepository(ReconciliationRecord);

    const persistedRows = await recordRepository.countBy({
      batchId,
    });

    const matchedRows = await recordRepository.countBy({
      batchId,
      status: ReconciliationRecordStatus.MATCHED,
    });

    const unmatchedRows = await recordRepository.countBy({
      batchId,
      status: ReconciliationRecordStatus.UNMATCHED,
    });

    expect(persistedRows).toBe(10000);
    expect(matchedRows).toBe(1);
    expect(unmatchedRows).toBe(9999);

    const reviewJobCount = await reviewQueue.getWaitingCount();

    expect(reviewJobCount).toBe(9999);

    console.table({
      totalRows: batch.totalRows,
      matchedRows: batch.matchedRows,
      unmatchedRows: batch.unmatchedRows,
      invalidRows: batch.invalidRows,
      persistedRows,
      reviewJobs: reviewJobCount,
      durationMs: duration.toFixed(2),
      rowsPerSecond: Math.round(totalRows / (duration / 1000)),
    });
  }, 240000);
});
