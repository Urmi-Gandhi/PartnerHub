import {
  Controller,
  Get,
  Param,
  NotFoundException,
  ParseUUIDPipe,
  Body,
  Post,
} from '@nestjs/common';
import { LoanService } from './loan.service.js';
import type { Loan, LenderSplit } from './interfaces/loan.interface.js';
import { UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../user/enums/user-role.enum.js';
import { CreatePartnerLoanDto } from '../partner/dto/create-partner-loan.dto.js';
import { ParsePartnerRefPipe } from '../partner/pipes/parse-partner-ref.pipe.js';

@Controller('loans')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.OPS, UserRole.FINANCE)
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

  /** Allows an internal OPS user to book a loan. */
  @Post()
  @Roles(UserRole.OPS)
  async createLoan(
    @Body() input: CreatePartnerLoanDto,
    @Body('partnerLoanRef', ParsePartnerRefPipe)
    partnerLoanRef: string,
  ): Promise<Loan> {
    return this.loanService.createLoan({
      partnerId: input.partnerId,
      partnerLoanRef,
      borrowerName: input.borrowerName.trim(),
      borrowerPan: input.borrowerPan,
      amount: input.amount,
      interestRate: input.rate,
      tenure: input.tenure,
    });
  }
}
