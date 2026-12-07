import { Body, Controller, Post } from '@nestjs/common';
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
  submitLoan(@Body() input: CreateLoanInput): Loan {
    return this.partnerService.submitLoan(input);
  }
}
