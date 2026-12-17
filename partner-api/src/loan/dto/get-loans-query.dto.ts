import { Type } from 'class-transformer';
import {
  IsOptional,
  IsInt,
  Min,
  Max,
  IsIn,
  IsString,
  MaxLength,
  IsUUID,
} from 'class-validator';
import type { LoanStatus } from '../interfaces/loan.interface.js';

export class GetLoansQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;

  @IsOptional()
  @IsIn([
    'BOOKED',
    'DISBURSEMENT_PENDING',
    'DISBURSED',
    'DISBURSE_FAILED',
    'COMPLETED',
  ])
  status?: LoanStatus;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsUUID()
  partnerId?: string;
}
