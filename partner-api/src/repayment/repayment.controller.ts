import {
  Controller,
  Post,
  Param,
  ParseUUIDPipe,
  UseGuards,
  HttpCode,
  HttpStatus,
  Get,
} from '@nestjs/common';
import { CollectionService } from './collection/collection.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../user/enums/user-role.enum.js';
import type { CollectionResponse } from './collection/collection.interface.js';
import { RepaymentQueryService } from './repayment-query.service.js';
import type {
  EmiResponse,
  LoanCollectionResponse,
  PaymentResponse,
  LoanAllocationsResponse,
} from './interfaces/repayment-response.interface.js';

@Controller('repayments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RepaymentController {
  constructor(
    private readonly collectionService: CollectionService,
    private readonly repaymentQueryService: RepaymentQueryService,
  ) {}

  /** Generates or reuses a collection for a due EMI. */
  @Post('emis/:emiId/collections')
  @Roles(UserRole.OPS)
  @HttpCode(HttpStatus.OK)
  async createCollection(
    @Param('emiId', ParseUUIDPipe) emiId: string,
  ): Promise<CollectionResponse> {
    return this.collectionService.createCollection(emiId);
  }

  /** Retrieves the loan's EMI schedule. */
  @Get('loans/:loanId/emis')
  @Roles(UserRole.OPS, UserRole.FINANCE)
  getEmis(
    @Param('loanId', ParseUUIDPipe) loanId: string,
  ): Promise<EmiResponse[]> {
    return this.repaymentQueryService.getEmis(loanId);
  }

  /** Retrieves the loan's collection records. */
  @Get('loans/:loanId/collections')
  @Roles(UserRole.OPS, UserRole.FINANCE)
  getCollections(
    @Param('loanId', ParseUUIDPipe) loanId: string,
  ): Promise<LoanCollectionResponse[]> {
    return this.repaymentQueryService.getCollections(loanId);
  }

  /** Retrieves the loan's payment history. */
  @Get('loans/:loanId/payments')
  @Roles(UserRole.OPS, UserRole.FINANCE)
  getPayments(
    @Param('loanId', ParseUUIDPipe) loanId: string,
  ): Promise<PaymentResponse[]> {
    return this.repaymentQueryService.getPayments(loanId);
  }

  /** Retrieves payment allocations and lender totals. */
  @Get('loans/:loanId/allocations')
  @Roles(UserRole.OPS, UserRole.FINANCE)
  getAllocations(
    @Param('loanId', ParseUUIDPipe) loanId: string,
  ): Promise<LoanAllocationsResponse> {
    return this.repaymentQueryService.getAllocations(loanId);
  }
}
