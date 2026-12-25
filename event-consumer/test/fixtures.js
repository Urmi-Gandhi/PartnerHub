/** Creates a valid loan disbursement event. */
export function createLoanEvent() {
  return {
    id: 'loan-disbursed-test-1',
    type: 'LoanDisbursed',
    version: 1,
    partnerId: 'partner-1',
    occurredAt: '2026-12-25T10:00:00.000Z',
    correlationId: 'correlation-1',
    data: {
      loanId: 'loan-1',
      partnerLoanRef: 'PARTNER-LOAN-1',
      disbursementId: 'disbursement-1',
      amount: 50000000,
      utr: 'UTR-TEST-001',
    },
  };
}

/** Creates a valid payment allocation event. */
export function createPaymentEvent() {
  return {
    id: 'payment-allocated-test-1',
    type: 'PaymentAllocated',
    version: 1,
    partnerId: 'partner-1',
    occurredAt: '2026-12-25T10:00:00.000Z',
    correlationId: 'correlation-1',
    data: {
      loanId: 'loan-1',
      partnerLoanRef: 'PARTNER-LOAN-1',
      paymentId: 'payment-1',
      emiId: 'emi-1',
      transactionReference: 'UTR-PAYMENT-001',
      amount: 40000,
      allocations: [
        {
          component: 'Principal',
          lenderType: 'Bank',
          amount: 32000,
        },
        {
          component: 'Principal',
          lenderType: 'NBFC',
          amount: 8000,
        },
      ],
    },
  };
}

/** Wraps a business event in an SQS message. */
export function createMessage(event) {
  return {
    MessageId: 'message-1',
    ReceiptHandle: 'receipt-1',
    Body: JSON.stringify(event),
  };
}
