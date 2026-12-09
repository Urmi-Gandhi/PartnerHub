import { Injectable } from '@nestjs/common';
import { LoanService } from '../loan/loan.service.js';
import type {
  CreateLoanInput,
  Loan,
} from '../loan/interfaces/loan.interface.js';

@Injectable()
export class PartnerService {
  constructor(private readonly loanService: LoanService) {}

  /** Submits a partner loan for transactional booking. */
  async submitLoan(input: CreateLoanInput): Promise<Loan> {
    return this.loanService.createLoan(input);
  }

  /** Retrieves all loans submitted by a partner. */
  async getPartnerLoans(partnerId: string): Promise<Loan[]> {
    return this.loanService.getLoansByPartnerId(partnerId);
  }
}
