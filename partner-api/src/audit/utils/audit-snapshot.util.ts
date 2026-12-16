import type { Loan } from '../../loan/interfaces/loan.interface.js';

/** Extracts approved loan fields for audit logging. */
export function createLoanAuditSnapshot(loan: Loan): Record<string, unknown> {
  return {
    id: loan.id,
    partnerId: loan.partnerId,
    partnerLoanRef: loan.partnerLoanRef,
    amount: loan.amount,
    interestRate: loan.interestRate,
    tenure: loan.tenure,
    status: loan.status,
    createdAt: loan.createdAt,
  };
}
