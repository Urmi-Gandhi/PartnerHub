import { BusinessEventType } from './events.constants.js';
import type {
  LoanDisbursedEvent,
  PaymentAllocatedEvent,
} from './interfaces/business-event.interface.js';

/** Creates a successful loan disbursement event. */
export function createLoanDisbursedEvent(
  partnerId: string,
  data: LoanDisbursedEvent['data'],
  occurredAt: string,
  correlationId: string | null,
): LoanDisbursedEvent {
  return {
    id: `loan-disbursed-${data.disbursementId}`,
    type: BusinessEventType.LOAN_DISBURSED,
    version: 1,
    partnerId,
    occurredAt,
    correlationId,
    data,
  };
}

/** Creates a successful payment allocation event. */
export function createPaymentAllocatedEvent(
  partnerId: string,
  data: PaymentAllocatedEvent['data'],
  occurredAt: string,
  correlationId: string | null,
): PaymentAllocatedEvent {
  return {
    id: `payment-allocated-${data.paymentId}`,
    type: BusinessEventType.PAYMENT_ALLOCATED,
    version: 1,
    partnerId,
    occurredAt,
    correlationId,
    data,
  };
}
