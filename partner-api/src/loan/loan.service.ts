import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  Loan,
  CreateLoanInput,
  LenderSplit,
} from './interfaces/loan.interface.js';
import { AllocationService } from '../repayment/allocation/allocation.service.js';

@Injectable()
export class LoanService {
  private readonly loans = new Map<string, Loan>();
  constructor(private readonly allocationService: AllocationService) {}

  /** Creates a new loan and stores it in memory. */
  createLoan(input: CreateLoanInput): Loan {
    const loan: Loan = {
      ...input,
      id: randomUUID(),
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };

    this.loans.set(loan.id, loan);

    return loan;
  }

  /** Retrieves a loan by its unique ID. */
  getLoanById(id: string): Loan | undefined {
    return this.loans.get(id);
  }

  /** Calculates the funding contribution of each lender for a loan. */
  getLenderSplit(id: string): LenderSplit | undefined {
    const loan = this.getLoanById(id);

    if (!loan) {
      return undefined;
    }

    const split = this.allocationService.split(loan.amount);

    return {
      loanId: loan.id,
      totalAmount: split.total,
      bank: {
        percentage: 80,
        amount: split.bank,
      },
      nbfc: {
        percentage: 20,
        amount: split.nbfc,
      },
    };
  }
}
