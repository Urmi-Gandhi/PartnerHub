import { Injectable } from '@nestjs/common';
import { LoanService } from '../loan/loan.service.js';
import type {
  CreateLoanInput,
  Loan,
} from '../loan/interfaces/loan.interface.js';
import type { AuditContext } from '../audit/interfaces/audit-context.interface.js';

@Injectable()
export class PartnerService {
  constructor(private readonly loanService: LoanService) {}

  /** Submits a loan with its audit context and idempotency key. */
  async submitLoan(
    input: CreateLoanInput,
    auditContext: AuditContext,
    idempotencyKey: string,
  ): Promise<Loan> {
    return this.loanService.createLoan(input, auditContext, idempotencyKey);
  }

  /** Retrieves all loans submitted by a partner. */
  async getPartnerLoans(partnerId: string): Promise<Loan[]> {
    return this.loanService.getLoansByPartnerId(partnerId);
  }
}
