import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import {
  Disbursement,
  DisbursementStatus,
} from './entities/disbursement.entity.js';
import { DisbursementAdapter } from './adapters/disbursement.adapter.js';
import { Loan } from '../loan/entities/loan.entity.js';
import { AuditService } from '../audit/audit.service.js';
import { AuditActorType } from '../audit/entities/audit-log.entity.js';
import type { BankWebhookDto } from '../webhook/dto/bank-webhook.dto.js';
import { BankDisbursementError } from './errors/bank-disbursement.error.js';
import { EmiService } from '../repayment/emi/emi.service.js';

@Injectable()
export class DisbursementService {
  private readonly logger = new Logger(DisbursementService.name);

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,

    private readonly disbursementAdapter: DisbursementAdapter,

    private readonly auditService: AuditService,

    private readonly emiService: EmiService,
  ) {}

  /** Creates a pending disbursement during loan booking. */
  async createDisbursement(
    loanId: string,
    amount: number,
    manager: EntityManager,
  ): Promise<Disbursement> {
    const disbursement = manager.create(Disbursement, {
      loanId,
      amount,
      status: DisbursementStatus.PENDING,
      utr: null,
      failureReason: null,
      disbursedAt: null,
    });

    return manager.save(Disbursement, disbursement);
  }

  /** Initiates bank disbursement after loan booking. */
  async initiateDisbursement(
    disbursement: Disbursement,
    correlationId: string | null,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const loan = await manager.findOne(Loan, {
        where: { id: disbursement.loanId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!loan) {
        throw new NotFoundException('Loan not found');
      }

      if (loan.status !== 'BOOKED') {
        throw new ConflictException('Loan is not eligible for disbursement');
      }

      const previousStatus = loan.status;

      loan.status = 'DISBURSEMENT_PENDING';

      await manager.save(Loan, loan);

      await this.auditService.createLog(
        {
          action: 'INITIATE_DISBURSEMENT',
          entityType: 'Loan',
          entityId: loan.id,
          actorType: AuditActorType.SYSTEM,
          actorId: null,
          correlationId,
          previousData: {
            status: previousStatus,
          },
          newData: {
            status: loan.status,
            disbursementId: disbursement.id,
          },
        },
        manager,
      );
    });

    try {
      await this.disbursementAdapter.initiateDisbursement({
        disbursementId: disbursement.id,
        loanId: disbursement.loanId,
        amount: disbursement.amount,
      });

      this.logger.log(`Bank acknowledged disbursement ${disbursement.id}`);
    } catch (error) {
      this.logger.error(
        `Unable to confirm bank disbursement: ${disbursement.id}`,
      );

      if (error instanceof BankDisbursementError && !error.outcomeUncertain) {
        await this.markDisbursementFailed(
          disbursement.id,
          disbursement.loanId,
          error.message,
          correlationId,
        );

        return;
      }

      await this.dataSource.getRepository(Disbursement).update(
        {
          id: disbursement.id,
          status: DisbursementStatus.PENDING,
        },
        {
          failureReason:
            'Bank acknowledgement not confirmed; investigation required',
        },
      );
    }
  }

  /** Applies a bank disbursement result within a transaction. */
  async processDisbursementResult(
    payload: BankWebhookDto,
    manager: EntityManager,
    correlationId: string | null,
  ): Promise<void> {
    const { data, event } = payload;

    const loan = await manager.findOne(Loan, {
      where: { id: data.loanId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!loan) {
      throw new NotFoundException('Loan not found');
    }

    const disbursement = await manager.findOne(Disbursement, {
      where: { id: data.disbursementId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!disbursement) {
      throw new NotFoundException('Disbursement not found');
    }

    if (
      disbursement.loanId !== loan.id ||
      disbursement.amount !== data.amount ||
      loan.amount !== data.amount
    ) {
      throw new BadRequestException('Disbursement details do not match');
    }

    const isSuccess = event === 'disbursement.success';

    const targetStatus = isSuccess
      ? DisbursementStatus.SUCCESS
      : DisbursementStatus.FAILED;

    const targetLoanStatus = isSuccess ? 'DISBURSED' : 'DISBURSE_FAILED';

    // Handle repeated terminal outcomes safely.
    if (
      disbursement.status === targetStatus &&
      loan.status === targetLoanStatus
    ) {
      if (isSuccess && disbursement.utr !== data.utr) {
        throw new ConflictException('Disbursement UTR does not match');
      }

      return;
    }

    if (
      disbursement.status !== DisbursementStatus.PENDING ||
      loan.status !== 'DISBURSEMENT_PENDING'
    ) {
      throw new ConflictException('Invalid disbursement status transition');
    }

    const previousData = {
      loanStatus: loan.status,
      disbursementStatus: disbursement.status,
      utr: disbursement.utr,
      failureReason: disbursement.failureReason,
    };

    loan.status = targetLoanStatus;
    disbursement.status = targetStatus;

    if (isSuccess) {
      if (!data.utr) {
        throw new BadRequestException('UTR is required');
      }

      disbursement.utr = data.utr;
      disbursement.disbursedAt = new Date(payload.createdAt);
      disbursement.failureReason = null;
    } else {
      disbursement.failureReason = 'Bank reported disbursement failure';
    }

    await manager.save(Loan, loan);
    await manager.save(Disbursement, disbursement);

    // Generate the repayment schedule after successful disbursement.
    if (isSuccess) {
      await this.emiService.createSchedule(
        loan.id,
        new Date(payload.createdAt),
        manager,
      );
    }

    await this.auditService.createLog(
      {
        action: isSuccess ? 'DISBURSEMENT_SUCCESS' : 'DISBURSEMENT_FAILED',
        entityType: 'Loan',
        entityId: loan.id,
        actorType: AuditActorType.SYSTEM,
        actorId: null,
        correlationId,
        previousData,
        newData: {
          loanStatus: loan.status,
          disbursementStatus: disbursement.status,
          disbursementId: disbursement.id,
          utr: disbursement.utr,
          failureReason: disbursement.failureReason,
        },
      },
      manager,
    );
  }

  /** Marks a confirmed bank connection failure atomically. */
  private async markDisbursementFailed(
    disbursementId: string,
    loanId: string,
    failureReason: string,
    correlationId: string | null,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const loan = await manager.findOne(Loan, {
        where: { id: loanId },
        lock: { mode: 'pessimistic_write' },
      });

      const disbursement = await manager.findOne(Disbursement, {
        where: { id: disbursementId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!loan || !disbursement) {
        throw new NotFoundException('Loan or disbursement not found');
      }

      if (disbursement.loanId !== loan.id) {
        throw new BadRequestException('Disbursement does not belong to loan');
      }

      if (
        loan.status !== 'DISBURSEMENT_PENDING' ||
        disbursement.status !== DisbursementStatus.PENDING
      ) {
        return;
      }

      const previousData = {
        loanStatus: loan.status,
        disbursementStatus: disbursement.status,
        failureReason: disbursement.failureReason,
      };

      loan.status = 'DISBURSE_FAILED';
      disbursement.status = DisbursementStatus.FAILED;
      disbursement.failureReason = failureReason;

      await manager.save(Loan, loan);
      await manager.save(Disbursement, disbursement);

      await this.auditService.createLog(
        {
          action: 'DISBURSEMENT_FAILED',
          entityType: 'Loan',
          entityId: loan.id,
          actorType: AuditActorType.SYSTEM,
          actorId: null,
          correlationId,
          previousData,
          newData: {
            loanStatus: loan.status,
            disbursementStatus: disbursement.status,
            disbursementId: disbursement.id,
            failureReason,
          },
        },
        manager,
      );
    });
  }
}
