import type { PaymentMethod } from '../enums/payment-method.enum.js';

/** Supported bank payment webhook events. */
export type PaymentEventType = 'payment.received' | 'payment.failed';

/** Represents payment information received from the bank. */
export interface BankPaymentData {
  collectionId: string;
  emiId: string;
  loanId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionReference: string;
  status: 'SUCCESS' | 'FAILED';
}

/** Represents a bank payment webhook. */
export interface BankPaymentEvent {
  id: string;
  event: PaymentEventType;
  data: BankPaymentData;
  createdAt: string;
}
