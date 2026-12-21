import type { PaymentMethod } from '../enums/payment-method.enum.js';
import type { CollectionStatus } from '../entities/collection.entity.js';

/** Represents a borrower repayment collection. */
export interface CollectionResponse {
  id: string;
  emiId: string;
  paymentMethod: PaymentMethod;
  expectedAmount: number;
  receivedAmount: number;
  reference: string;
  paymentLink: string | null;
  status: CollectionStatus;
}

/** Represents a UPI collection request sent to the bank. */
export interface UpiCollectionRequest {
  collectionId: string;
  emiId: string;
  loanId: string;
  amount: number;
  reference: string;
}

/** Represents a UPI collection response from the bank. */
export interface UpiCollectionResponse {
  message: string;
  data: {
    collectionId: string;
    reference: string;
    paymentLink: string;
  };
}
