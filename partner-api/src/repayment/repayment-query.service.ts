import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { Loan } from '../loan/entities/loan.entity.js';
import { LenderType } from '../loan/entities/lender-share.entity.js';
import { Emi } from './entities/emi.entity.js';
import { Collection } from './entities/collection.entity.js';
import { Payment } from './entities/payment.entity.js';
import { Allocation } from './entities/allocation.entity.js';

import type {
  EmiResponse,
  LoanCollectionResponse,
  PaymentResponse,
  LoanAllocationsResponse,
} from './interfaces/repayment-response.interface.js';

@Injectable()
export class RepaymentQueryService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  /** Ensures the requested loan exists. */
  private async validateLoan(loanId: string): Promise<void> {
    const exists = await this.dataSource
      .getRepository(Loan)
      .existsBy({ id: loanId });

    if (!exists) {
      throw new NotFoundException('Loan not found');
    }
  }

  /** Retrieves the EMI schedule and outstanding balances. */
  async getEmis(loanId: string): Promise<EmiResponse[]> {
    await this.validateLoan(loanId);

    const emis = await this.dataSource.getRepository(Emi).find({
      where: { loanId },
      order: { installmentNumber: 'ASC' },
    });

    return emis.map((emi) => ({
      id: emi.id,
      loanId: emi.loanId,
      installmentNumber: emi.installmentNumber,
      dueDate: emi.dueDate,
      principalDue: emi.principalDue,
      interestDue: emi.interestDue,
      penaltyDue: emi.penaltyDue,
      outstandingPrincipal: emi.outstandingPrincipal,
      outstandingInterest: emi.outstandingInterest,
      outstandingPenalty: emi.outstandingPenalty,
      totalDue: emi.principalDue + emi.interestDue + emi.penaltyDue,
      totalOutstanding:
        emi.outstandingPrincipal +
        emi.outstandingInterest +
        emi.outstandingPenalty,
      status: emi.status,
    }));
  }

  /** Retrieves all collections associated with a loan. */
  async getCollections(loanId: string): Promise<LoanCollectionResponse[]> {
    await this.validateLoan(loanId);

    const collections = await this.dataSource.getRepository(Collection).find({
      where: {
        emi: { loanId },
      },
      relations: {
        emi: true,
      },
      order: {
        emi: { installmentNumber: 'ASC' },
        createdAt: 'ASC',
      },
    });

    return collections.map((collection) => ({
      id: collection.id,
      emiId: collection.emiId,
      installmentNumber: collection.emi.installmentNumber,
      paymentMethod: collection.paymentMethod,
      expectedAmount: collection.expectedAmount,
      receivedAmount: collection.receivedAmount,
      reference: collection.reference,
      paymentLink: collection.paymentLink,
      status: collection.status,
    }));
  }

  /** Retrieves successful and failed payment attempts. */
  async getPayments(loanId: string): Promise<PaymentResponse[]> {
    await this.validateLoan(loanId);

    const payments = await this.dataSource.getRepository(Payment).find({
      where: { loanId },
      relations: {
        emi: true,
      },
      order: {
        createdAt: 'DESC',
        id: 'DESC',
      },
    });

    return payments.map((payment) => ({
      id: payment.id,
      loanId: payment.loanId,
      emiId: payment.emiId,
      collectionId: payment.collectionId,
      installmentNumber: payment.emi?.installmentNumber ?? null,
      amount: payment.amount,
      paymentMethod: payment.paymentMethod,
      transactionReference: payment.transactionReference,
      status: payment.status,
      failureReason: payment.failureReason,
      paidAt: payment.paidAt?.toISOString() ?? null,
      createdAt: payment.createdAt.toISOString(),
    }));
  }

  /** Retrieves allocations and calculates lender totals. */
  async getAllocations(loanId: string): Promise<LoanAllocationsResponse> {
    await this.validateLoan(loanId);

    const allocations = await this.dataSource.getRepository(Allocation).find({
      where: {
        payment: { loanId },
      },
      order: {
        createdAt: 'ASC',
        id: 'ASC',
      },
    });

    let bank = 0;
    let nbfc = 0;

    for (const allocation of allocations) {
      if (allocation.lenderType === LenderType.BANK) {
        bank += allocation.amount;
      } else if (allocation.lenderType === LenderType.NBFC) {
        nbfc += allocation.amount;
      }
    }

    return {
      allocations: allocations.map((allocation) => ({
        id: allocation.id,
        paymentId: allocation.paymentId,
        component: allocation.component,
        lenderType: allocation.lenderType,
        amount: allocation.amount,
      })),
      summary: {
        bank,
        nbfc,
        total: bank + nbfc,
      },
    };
  }
}
