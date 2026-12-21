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
  IsEnum,
  ValidateNested,
  Matches,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentMethod } from '../../repayment/enums/payment-method.enum.js';
import type {
  BankPaymentData,
  BankPaymentEvent,
  PaymentEventType,
} from '../../repayment/payment/payment.interface.js';

/** Validates payment information received from the bank. */
export class BankPaymentWebhookDataDto implements BankPaymentData {
  @IsUUID()
  collectionId: string;

  @IsUUID()
  emiId: string;

  @IsUUID()
  loanId: string;

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amount: number;

  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(/^\S+$/)
  transactionReference: string;

  @IsIn(['SUCCESS', 'FAILED'])
  status: 'SUCCESS' | 'FAILED';
}

/** Validates a bank payment webhook payload. */
export class BankPaymentWebhookDto implements BankPaymentEvent {
  @IsUUID()
  id: string;

  @IsIn(['payment.received', 'payment.failed'])
  event: PaymentEventType;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => BankPaymentWebhookDataDto)
  data: BankPaymentWebhookDataDto;

  @IsISO8601({ strict: true })
  createdAt: string;
}
