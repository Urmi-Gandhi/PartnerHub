import {
  IsUUID,
  IsString,
  IsNotEmpty,
  IsInt,
  IsNumber,
  Min,
  Max,
  MaxLength,
  Matches,
} from 'class-validator';

/** Defines and validates incoming partner loan requests. */
export class CreatePartnerLoanDto {
  @IsUUID()
  partnerId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(/\S/, {
    message: 'Partner loan reference cannot be blank',
  })
  partnerLoanRef: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @Matches(/\S/, {
    message: 'Borrower name cannot be blank',
  })
  borrowerName: string;

  @IsString()
  @Matches(/^[A-Z]{5}[0-9]{4}[A-Z]$/, {
    message: 'Borrower PAN must be in a valid format',
  })
  borrowerPan: string;

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amount: number;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  tenure: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999.99)
  rate: number;
}
