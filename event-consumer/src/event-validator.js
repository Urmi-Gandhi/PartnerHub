const supportedEvents = new Set(['LoanDisbursed', 'PaymentAllocated']);

/** Parses and validates a business event envelope. */
export function parseBusinessEvent(body) {
  if (!body) {
    throw new Error('Empty SQS message body');
  }

  const event = JSON.parse(body);

  if (
    !event ||
    typeof event.id !== 'string' ||
    !event.id ||
    !supportedEvents.has(event.type) ||
    event.version !== 1 ||
    typeof event.partnerId !== 'string' ||
    !event.partnerId ||
    typeof event.occurredAt !== 'string' ||
    Number.isNaN(Date.parse(event.occurredAt)) ||
    !event.data ||
    typeof event.data.loanId !== 'string' ||
    !Number.isSafeInteger(event.data.amount) ||
    event.data.amount <= 0
  ) {
    throw new Error('Invalid business event');
  }

  if (event.type === 'LoanDisbursed') {
    if (typeof event.data.disbursementId !== 'string' || typeof event.data.utr !== 'string') {
      throw new Error('Invalid disbursement event');
    }
  }

  if (event.type === 'PaymentAllocated') {
    if (
      typeof event.data.paymentId !== 'string' ||
      typeof event.data.transactionReference !== 'string' ||
      !Array.isArray(event.data.allocations)
    ) {
      throw new Error('Invalid payment allocation event');
    }

    for (const allocation of event.data.allocations) {
      if (
        !allocation ||
        typeof allocation.component !== 'string' ||
        typeof allocation.lenderType !== 'string' ||
        !Number.isSafeInteger(allocation.amount) ||
        allocation.amount <= 0
      ) {
        throw new Error('Invalid lender allocation');
      }
    }
  }

  return event;
}
