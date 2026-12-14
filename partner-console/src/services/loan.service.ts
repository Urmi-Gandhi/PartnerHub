import { apiRequest } from './api.service';
import type { CreateLoanRequest, LoanResponse } from '../types/loan.types';

export { ApiError } from './api.service';

/** Creates a loan using internal JWT authentication. */
export function createLoan(input: CreateLoanRequest): Promise<LoanResponse> {
  return apiRequest<LoanResponse>('/loans', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
