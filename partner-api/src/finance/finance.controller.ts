import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../user/enums/user-role.enum.js';
import { SettlementService } from './settlement/settlement.service.js';
import { SettlementQueueService } from './settlement/settlement-queue.service.js';
import { GenerateSettlementDto } from './dto/generate-settlement.dto.js';
import { getPreviousSettlementDate } from './settlement/settlement-date.util.js';

@Controller('finance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.FINANCE)
export class FinanceController {
  constructor(
    private readonly settlementService: SettlementService,
    private readonly settlementQueueService: SettlementQueueService,
  ) {}

  /** Returns settlement records for authorized finance users. */
  @Get('settlements')
  async getSettlements() {
    const settlements = await this.settlementService.getSettlements();

    return {
      message: 'Finance access granted',
      settlements,
    };
  }

  /** Queues settlement calculation for a completed date. */
  @Post('settlements/generate')
  @HttpCode(HttpStatus.ACCEPTED)
  async generateSettlement(@Body() input: GenerateSettlementDto) {
    const latestDate = getPreviousSettlementDate();

    if (input.settlementDate > latestDate) {
      throw new BadRequestException(
        'Settlement date must be a completed UTC date',
      );
    }

    const jobId = await this.settlementQueueService.enqueueSettlement(
      input.settlementDate,
    );

    return {
      message: 'Settlement job queued',
      jobId,
      settlementDate: input.settlementDate,
    };
  }
}
