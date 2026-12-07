import { Injectable } from '@nestjs/common';
import { LoanService } from '../loan/loan.service.js';
import type {
  CreateLoanInput,
  Loan,
} from '../loan/interfaces/loan.interface.js';

@Injectable()
export class PartnerService {
  constructor(private readonly loanService: LoanService) {}

  /** Submits a partner loan for creation. */
  submitLoan(input: CreateLoanInput): Loan {
    return this.loanService.createLoan(input);
  }
}
