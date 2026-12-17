import {
  IsString,
  IsNotEmpty,
  IsUUID,
  IsIn,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsISO8601,
  IsDefined,
  IsObject,
  ValidateNested,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';

export class BankWebhookDataDto {
  @IsUUID()
  disbursementId: string;

  @IsUUID()
  loanId: string;

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amount: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  utr?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['FAILED'])
  status?: 'FAILED';
}

export class BankWebhookDto {
  @IsUUID()
  id: string;

  @IsIn(['disbursement.success', 'disbursement.failed'])
  event: 'disbursement.success' | 'disbursement.failed';

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => BankWebhookDataDto)
  data: BankWebhookDataDto;

  @IsISO8601({ strict: true })
  createdAt: string;
}
