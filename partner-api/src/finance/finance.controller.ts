import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../user/enums/user-role.enum.js';

@Controller('finance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.FINANCE)
export class FinanceController {
  /** Returns settlement records for authorized finance users. */
  @Get('settlements')
  getSettlements() {
    return {
      message: 'Finance access granted',
      settlements: [],
    };
  }
}
