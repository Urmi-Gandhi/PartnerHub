import {
  Body,
  Controller,
  Post,
  Get,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { PartnerService } from './partner.service.js';
import { CreatePartnerLoanDto } from './dto/create-partner-loan.dto.js';
import { ParsePartnerRefPipe } from './pipes/parse-partner-ref.pipe.js';
import type { Loan } from '../loan/interfaces/loan.interface.js';

@Controller('partner')
export class PartnerController {
  constructor(private readonly partnerService: PartnerService) {}

  /** Validates and submits a new partner loan. */
  @Post('loans')
  async submitLoan(
    @Body() input: CreatePartnerLoanDto,
    @Body('partnerLoanRef', ParsePartnerRefPipe)
    partnerLoanRef: string,
  ): Promise<Loan> {
    return this.partnerService.submitLoan({
      partnerId: input.partnerId,
      partnerLoanRef,
      borrowerName: input.borrowerName.trim(),
      borrowerPan: input.borrowerPan,
      amount: input.amount,
      interestRate: input.rate,
      tenure: input.tenure,
    });
  }

  /** Retrieves all loans belonging to a partner. */
  @Get(':partnerId/loans')
  async getPartnerLoans(
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
  ): Promise<Loan[]> {
    return this.partnerService.getPartnerLoans(partnerId);
  }
}
