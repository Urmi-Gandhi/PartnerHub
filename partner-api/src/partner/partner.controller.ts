import {
  Body,
  Controller,
  Post,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { PartnerService } from './partner.service.js';
import { CreatePartnerLoanDto } from './dto/create-partner-loan.dto.js';
import { ParsePartnerRefPipe } from './pipes/parse-partner-ref.pipe.js';
import { PartnerApiKeyGuard } from './guards/partner-api-key.guard.js';
import type { PartnerRequest } from './interfaces/partner-request.interface.js';
import type { Loan } from '../loan/interfaces/loan.interface.js';

@Controller('partner')
@UseGuards(PartnerApiKeyGuard)
export class PartnerController {
  constructor(private readonly partnerService: PartnerService) {}

  /** Creates a loan for the authenticated partner. */
  @Post('loans')
  async submitLoan(
    @Body() input: CreatePartnerLoanDto,
    @Body('partnerLoanRef', ParsePartnerRefPipe)
    partnerLoanRef: string,
    @Req() request: PartnerRequest,
  ): Promise<Loan> {
    this.verifyPartnerAccess(request, input.partnerId);

    return this.partnerService.submitLoan({
      partnerId: request.partner.id,
      partnerLoanRef,
      borrowerName: input.borrowerName.trim(),
      borrowerPan: input.borrowerPan,
      amount: input.amount,
      interestRate: input.rate,
      tenure: input.tenure,
    });
  }

  /** Returns loans belonging to the authenticated partner. */
  @Get(':partnerId/loans')
  async getPartnerLoans(
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Req() request: PartnerRequest,
  ): Promise<Loan[]> {
    this.verifyPartnerAccess(request, partnerId);

    return this.partnerService.getPartnerLoans(request.partner.id);
  }

  /** Prevents partners from accessing another partner's data. */
  private verifyPartnerAccess(
    request: PartnerRequest,
    partnerId: string,
  ): void {
    if (request.partner.id !== partnerId.toLowerCase()) {
      throw new ForbiddenException(
        'You cannot access another partner’s resources',
      );
    }
  }
}
