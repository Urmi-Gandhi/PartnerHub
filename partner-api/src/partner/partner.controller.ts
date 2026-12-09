import {
  Body,
  Controller,
  Post,
  Get,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { PartnerService } from './partner.service.js';
import type {
  CreateLoanInput,
  Loan,
} from '../loan/interfaces/loan.interface.js';

@Controller('partner')
export class PartnerController {
  constructor(private readonly partnerService: PartnerService) {}

  /** Accepts a loan submission from a partner. */
  @Post('loans')
  async submitLoan(@Body() input: CreateLoanInput): Promise<Loan> {
    return this.partnerService.submitLoan(input);
  }

  /** Retrieves all loans belonging to a specific partner. */
  @Get(':partnerId/loans')
  async getPartnerLoans(
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
  ): Promise<Loan[]> {
    return this.partnerService.getPartnerLoans(partnerId);
  }
}
