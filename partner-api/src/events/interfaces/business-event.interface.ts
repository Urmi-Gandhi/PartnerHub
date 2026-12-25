import type { BusinessEventType } from '../events.constants.js';

interface BaseBusinessEvent {
  id: string;
  version: 1;
  partnerId: string;
  occurredAt: string;
  correlationId: string | null;
}

export interface LoanDisbursedEvent extends BaseBusinessEvent {
  type: BusinessEventType.LOAN_DISBURSED;

  data: {
    loanId: string;
    partnerLoanRef: string | null;
    disbursementId: string;
    amount: number;
    utr: string;
  };
}

export interface PaymentAllocatedEvent extends BaseBusinessEvent {
  type: BusinessEventType.PAYMENT_ALLOCATED;

  data: {
    loanId: string;
    partnerLoanRef: string | null;
    paymentId: string;
    emiId: string | null;
    transactionReference: string;
    amount: number;

    allocations: {
      component: string;
      lenderType: string;
      amount: number;
    }[];
  };
}

export type BusinessEvent = LoanDisbursedEvent | PaymentAllocatedEvent;
