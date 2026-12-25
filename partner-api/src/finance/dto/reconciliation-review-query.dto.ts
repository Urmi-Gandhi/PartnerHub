import { Type } from 'class-transformer';
import { IsInt, Min, Max, IsEnum, IsOptional } from 'class-validator';
import { ReconciliationReviewStatus } from '../reconciliation/reconciliation.enums.js';

export class ReconciliationReviewQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;

  @IsOptional()
  @IsEnum(ReconciliationReviewStatus)
  reviewStatus?: ReconciliationReviewStatus;
}
