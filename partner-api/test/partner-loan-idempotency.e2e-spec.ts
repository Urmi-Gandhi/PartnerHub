import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { Partner } from '../src/partner/entities/partner.entity.js';
import { Loan } from '../src/loan/entities/loan.entity.js';
import { LenderShare } from '../src/loan/entities/lender-share.entity.js';
import { Disbursement } from '../src/disbursement/entities/disbursement.entity.js';
import { IdempotencyKey } from '../src/partner/entities/idempotency-key.entity.js';
import { AuditLog } from '../src/audit/entities/audit-log.entity.js';
import { DisbursementAdapter } from '../src/disbursement/adapters/disbursement.adapter.js';
import { hashApiKey } from '../src/partner/utils/api-key.util.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';

describe('Partner loan idempotency (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let partnerId: string;
  let apiKey: string;

  const mockBankAdapter = {
    initiateDisbursement: vi.fn().mockResolvedValue({}),
  };

  /** Builds a valid loan request with a unique partner reference. */
  function createLoanPayload() {
    return {
      partnerId,
      partnerLoanRef: `E2E-${randomUUID()}`,
      borrowerName: 'Rahul Sharma',
      borrowerPan: 'ABCDE1234F',
      amount: 50000000,
      rate: 12,
      tenure: 24,
    };
  }

  /** Submits an authenticated partner loan request. */
  function submitLoan(
    payload: ReturnType<typeof createLoanPayload>,
    idempotencyKey?: string,
  ) {
    const req = request(app.getHttpServer())
      .post('/partner/loans')
      .set('x-api-key', apiKey);

    if (idempotencyKey !== undefined) {
      req.set('Idempotency-Key', idempotencyKey);
    }

    return req.send(payload);
  }

  /** Verifies that duplicate requests created only one loan. */
  async function verifySingleLoan(
    partnerLoanRef: string,
    expectedKeyCount: number,
  ): Promise<void> {
    const loans = await dataSource.getRepository(Loan).find({
      where: {
        partnerId,
        partnerLoanRef,
      },
    });

    expect(loans).toHaveLength(1);

    const loanId = loans[0]!.id;

    const lenderShareCount = await dataSource
      .getRepository(LenderShare)
      .countBy({ loanId });

    const disbursementCount = await dataSource
      .getRepository(Disbursement)
      .countBy({ loanId });

    const idempotencyKeyCount = await dataSource
      .getRepository(IdempotencyKey)
      .countBy({ partnerId, loanId });

    expect(lenderShareCount).toBe(2);
    expect(disbursementCount).toBe(1);
    expect(idempotencyKeyCount).toBe(expectedKeyCount);

    expect(mockBankAdapter.initiateDisbursement).toHaveBeenCalledTimes(1);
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

    const schedulerRegistry = app.get(SchedulerRegistry);

    for (const name of schedulerRegistry.getCronJobs().keys()) {
      schedulerRegistry.deleteCronJob(name);
    }
  });

  beforeEach(async () => {
    mockBankAdapter.initiateDisbursement.mockClear();

    apiKey = `ph_${randomBytes(32).toString('hex')}`;

    const partner = await dataSource.getRepository(Partner).save({
      name: `E2E Partner ${randomUUID()}`,
      isActive: true,
      supportsUpi: true,
      apiKeyHash: hashApiKey(apiKey),
    });

    partnerId = partner.id;
  });

  afterEach(async () => {
    if (!dataSource || !partnerId) {
      return;
    }

    const loans = await dataSource.getRepository(Loan).find({
      where: { partnerId },
    });

    await dataSource.transaction(async (manager) => {
      await manager.delete(IdempotencyKey, { partnerId });

      for (const loan of loans) {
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
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('should create a loan with a valid idempotency key', async () => {
    const payload = createLoanPayload();

    await submitLoan(payload, randomUUID()).expect(201);

    await verifySingleLoan(payload.partnerLoanRef, 1);
  });

  it('should return the same loan for the same key and payload', async () => {
    const payload = createLoanPayload();
    const key = randomUUID();

    const first = await submitLoan(payload, key).expect(201);
    const second = await submitLoan(payload, key).expect(201);

    expect(second.body).toMatchObject({
      id: first.body.id,
    });

    await verifySingleLoan(payload.partnerLoanRef, 1);
  });

  it('should reject the same key with a different payload', async () => {
    const payload = createLoanPayload();
    const key = randomUUID();

    await submitLoan(payload, key).expect(201);

    await submitLoan(
      {
        ...payload,
        amount: payload.amount + 10000,
      },
      key,
    ).expect(409);

    await verifySingleLoan(payload.partnerLoanRef, 1);
  });

  it('should return the same loan for different keys and the same reference', async () => {
    const payload = createLoanPayload();

    const first = await submitLoan(payload, randomUUID()).expect(201);

    const second = await submitLoan(payload, randomUUID()).expect(201);

    expect(second.body).toMatchObject({
      id: first.body.id,
    });

    await verifySingleLoan(payload.partnerLoanRef, 2);
  });

  it('should reject a different payload with the same loan reference', async () => {
    const payload = createLoanPayload();

    await submitLoan(payload, randomUUID()).expect(201);

    await submitLoan(
      {
        ...payload,
        amount: payload.amount + 10000,
      },
      randomUUID(),
    ).expect(409);

    await verifySingleLoan(payload.partnerLoanRef, 1);
  });

  it('should reject a missing idempotency key', async () => {
    const payload = createLoanPayload();

    await submitLoan(payload).expect(400);

    const loanCount = await dataSource
      .getRepository(Loan)
      .countBy({ partnerId });

    expect(loanCount).toBe(0);

    expect(mockBankAdapter.initiateDisbursement).not.toHaveBeenCalled();
  });

  it('should create only one loan for 10 concurrent requests with the same key', async () => {
    const payload = createLoanPayload();
    const key = randomUUID();

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => submitLoan(payload, key).expect(201)),
    );

    const loanIds = new Set(responses.map((response) => response.body.id));

    expect(loanIds.size).toBe(1);

    await verifySingleLoan(payload.partnerLoanRef, 1);
  });

  it('should create only one loan for 10 concurrent requests with different keys', async () => {
    const payload = createLoanPayload();

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        submitLoan(payload, randomUUID()).expect(201),
      ),
    );

    const loanIds = new Set(responses.map((response) => response.body.id));

    expect(loanIds.size).toBe(1);

    await verifySingleLoan(payload.partnerLoanRef, 10);
  });
});
