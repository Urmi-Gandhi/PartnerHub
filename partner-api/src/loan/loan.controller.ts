import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { LoanService } from './loan.service.js';
import type { Loan, LenderSplit } from './interfaces/loan.interface.js';

@Controller('loans')
export class LoanController {
  constructor(private readonly loanService: LoanService) {}

  /** Retrieves an existing loan by its unique ID. */
  @Get(':id')
  getLoanById(@Param('id') id: string): Loan {
    const loan = this.loanService.getLoanById(id);

    if (!loan) {
      throw new NotFoundException(`Loan ${id} not found`);
    }

    return loan;
  }

  /** Retrieves the funding contribution of each lender. */
  @Get(':id/lender-split')
  getLenderSplit(@Param('id') id: string): LenderSplit {
    const lenderSplit = this.loanService.getLenderSplit(id);

    if (!lenderSplit) {
      throw new NotFoundException(`Loan ${id} not found`);
    }

    return lenderSplit;
  }
}
