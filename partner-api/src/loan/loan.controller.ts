import {
  Controller,
  Get,
  Param,
  NotFoundException,
  ParseUUIDPipe,
} from '@nestjs/common';
import { LoanService } from './loan.service.js';
import type { Loan, LenderSplit } from './interfaces/loan.interface.js';

@Controller('loans')
export class LoanController {
  constructor(private readonly loanService: LoanService) {}

  /** Retrieves an existing loan by its unique ID. */
  @Get(':id')
  async getLoanById(@Param('id', ParseUUIDPipe) id: string): Promise<Loan> {
    const loan = await this.loanService.getLoanById(id);

    if (!loan) {
      throw new NotFoundException(`Loan ${id} not found`);
    }

    return loan;
  }

  /** Retrieves the stored funding contribution of each lender. */
  @Get(':id/lender-split')
  async getLenderSplit(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LenderSplit> {
    const lenderSplit = await this.loanService.getLenderSplit(id);

    if (!lenderSplit) {
      throw new NotFoundException(`Loan ${id} not found`);
    }

    return lenderSplit;
  }
}
