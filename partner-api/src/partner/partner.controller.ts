import {
  Body,
  Controller,
  Post,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
  ForbiddenException,
  UseInterceptors,
  Headers,
} from '@nestjs/common';
import { PartnerService } from './partner.service.js';
import { CreatePartnerLoanDto } from './dto/create-partner-loan.dto.js';
import { ParsePartnerRefPipe } from './pipes/parse-partner-ref.pipe.js';
import { PartnerApiKeyGuard } from './guards/partner-api-key.guard.js';
import { CurrentPartner } from './decorators/current-partner.decorator.js';
import type { AuthenticatedPartner } from './interfaces/partner-request.interface.js';
import type { Loan } from '../loan/interfaces/loan.interface.js';
import { Audit } from '../audit/decorators/audit.decorator.js';
import { CurrentAuditContext } from '../audit/decorators/current-audit-context.decorator.js';
import type { AuditContext } from '../audit/interfaces/audit-context.interface.js';
import { PartnerRequestCountInterceptor } from './interceptors/partner-request-count.interceptor.js';
import { ParseIdempotencyKeyPipe } from './pipes/parse-idempotency-key.pipe.js';
import { PartnerRateLimitGuard } from './guards/partner-rate-limit.guard.js';

@Controller('partner')
@UseGuards(PartnerApiKeyGuard, PartnerRateLimitGuard)
@UseInterceptors(PartnerRequestCountInterceptor)
export class PartnerController {
  constructor(private readonly partnerService: PartnerService) {}

  /** Creates a loan using the partner's idempotency key. */
  @Post('loans')
  @Audit('CREATE_LOAN', 'Loan')
  async submitLoan(
    @Body() input: CreatePartnerLoanDto,
    @Body('partnerLoanRef', ParsePartnerRefPipe)
    partnerLoanRef: string,
    @CurrentPartner() partner: AuthenticatedPartner,
    @CurrentAuditContext() auditContext: AuditContext,
    @Headers('idempotency-key') rawIdempotencyKey: unknown,
  ): Promise<Loan> {
    this.verifyPartnerAccess(partner, input.partnerId);

    const idempotencyKey = new ParseIdempotencyKeyPipe().transform(
      rawIdempotencyKey,
    );

    return this.partnerService.submitLoan(
      {
        partnerId: partner.id,
        partnerLoanRef,
        borrowerName: input.borrowerName.trim(),
        borrowerPan: input.borrowerPan,
        amount: input.amount,
        interestRate: input.rate,
        tenure: input.tenure,
      },
      auditContext,
      idempotencyKey,
    );
  }

  /** Returns loans belonging to the authenticated partner. */
  @Get(':partnerId/loans')
  async getPartnerLoans(
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @CurrentPartner() partner: AuthenticatedPartner,
  ): Promise<Loan[]> {
    this.verifyPartnerAccess(partner, partnerId);

    return this.partnerService.getPartnerLoans(partner.id);
  }

  /** Prevents partners from accessing another partner's data. */
  private verifyPartnerAccess(
    partner: AuthenticatedPartner,
    partnerId: string,
  ): void {
    if (partner.id !== partnerId.toLowerCase()) {
      throw new ForbiddenException(
        'You cannot access another partner’s resources',
      );
    }
  }
}
