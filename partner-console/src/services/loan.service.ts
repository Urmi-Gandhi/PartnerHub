import { apiRequest } from './api.service';
import type {
  CreateLoanRequest,
  LoanResponse,
  GetLoansQuery,
  LenderSplitResponse,
} from '../types/loan.types';
import type { PaginatedResponse } from '../types/pagination.types';

export { ApiError } from './api.service';

/** Creates a new loan. */
export function createLoan(input: CreateLoanRequest): Promise<LoanResponse> {
  return apiRequest<LoanResponse>('/loans', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** Retrieves loans with optional pagination and filters. */
export function getLoans(query: GetLoansQuery = {}): Promise<PaginatedResponse<LoanResponse>> {
  const params = new URLSearchParams();

  if (query.page !== undefined) {
    params.set('page', String(query.page));
  }

  if (query.limit !== undefined) {
    params.set('limit', String(query.limit));
  }

  if (query.status) {
    params.set('status', query.status);
  }

  if (query.search?.trim()) {
    params.set('search', query.search.trim());
  }

  if (query.partnerId) {
    params.set('partnerId', query.partnerId);
  }

  const queryString = params.toString();

  const endpoint = queryString ? `/loans?${queryString}` : '/loans';

  return apiRequest<PaginatedResponse<LoanResponse>>(endpoint);
}

/** Retrieves an individual loan by its ID. */
export function getLoanById(id: string): Promise<LoanResponse> {
  return apiRequest<LoanResponse>(`/loans/${id}`);
}

/** Retrieves the stored lender contributions for a loan. */
export function getLenderSplit(id: string): Promise<LenderSplitResponse> {
  return apiRequest<LenderSplitResponse>(`/loans/${id}/lender-split`);
}
