import type {
  EmiResponse,
  LoanCollectionResponse,
  PaymentResponse,
  LoanAllocationsResponse,
} from '../types/repayment.types';

import { apiRequest } from './api.service';

/** Retrieves the EMI schedule for a loan. */
export function getEmis(loanId: string): Promise<EmiResponse[]> {
  return apiRequest<EmiResponse[]>(`/repayments/loans/${loanId}/emis`);
}

/** Retrieves collection records for a loan. */
export function getCollections(loanId: string): Promise<LoanCollectionResponse[]> {
  return apiRequest<LoanCollectionResponse[]>(`/repayments/loans/${loanId}/collections`);
}

/** Retrieves the payment history for a loan. */
export function getPayments(loanId: string): Promise<PaymentResponse[]> {
  return apiRequest<PaymentResponse[]>(`/repayments/loans/${loanId}/payments`);
}

/** Retrieves allocations and lender repayment totals. */
export function getAllocations(loanId: string): Promise<LoanAllocationsResponse> {
  return apiRequest<LoanAllocationsResponse>(`/repayments/loans/${loanId}/allocations`);
}
