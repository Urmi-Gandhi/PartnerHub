import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { LessThan } from 'typeorm';
import {
  Payment,
  PaymentStatus,
} from '../../repayment/entities/payment.entity.js';
import { ReconciliationRecord } from '../entities/reconciliation-record.entity.js';
import {
  ReconciliationRecordStatus,
  ReconciliationMismatchReason,
} from './reconciliation.enums.js';
import type {
  ParsedBankStatementRow,
  ReconciliationMatchResult,
} from './reconciliation.interface.js';

@Injectable()
export class ReconciliationMatcherService {
  constructor(private readonly dataSource: DataSource) {}

  /** Builds an unmatched reconciliation result. */
  private unmatched(
    reason: ReconciliationMismatchReason,
  ): ReconciliationMatchResult {
    return {
      paymentId: null,
      status: ReconciliationRecordStatus.UNMATCHED,
      mismatchReason: reason,
    };
  }

  /** Matches a statement row against a successful payment. */
  async matchPayment(
    batchId: string,
    row: ParsedBankStatementRow,
  ): Promise<ReconciliationMatchResult> {
    const duplicate = await this.dataSource
      .getRepository(ReconciliationRecord)
      .existsBy({
        batchId,
        utr: row.utr,
        rowNumber: LessThan(row.rowNumber),
      });

    if (duplicate) {
      return this.unmatched(ReconciliationMismatchReason.DUPLICATE_UTR);
    }

    const payment = await this.dataSource.getRepository(Payment).findOneBy({
      transactionReference: row.utr,
    });

    if (!payment) {
      return this.unmatched(ReconciliationMismatchReason.PAYMENT_NOT_FOUND);
    }

    if (payment.status !== PaymentStatus.SUCCESS) {
      return this.unmatched(
        ReconciliationMismatchReason.PAYMENT_NOT_SUCCESSFUL,
      );
    }

    if (payment.amount !== row.amount) {
      return this.unmatched(ReconciliationMismatchReason.AMOUNT_MISMATCH);
    }

    return {
      paymentId: payment.id,
      status: ReconciliationRecordStatus.MATCHED,
      mismatchReason: null,
    };
  }
}
