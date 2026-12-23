import { IsDateString, IsString, Matches } from 'class-validator';

export class GenerateSettlementDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  settlementDate!: string;
}
