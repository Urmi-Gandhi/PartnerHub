import { Type } from 'class-transformer';
import { IsInt, Min, Max } from 'class-validator';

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
}
