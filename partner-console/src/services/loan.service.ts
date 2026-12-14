import type { CreateLoanRequest, LoanResponse, ApiErrorResponse } from '../types/loan.types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

/** Represents a standardized error returned by the backend. */
export class ApiError extends Error {
  public readonly details: ApiErrorResponse;

  constructor(details: ApiErrorResponse) {
    super(Array.isArray(details.message) ? details.message.join(', ') : details.message);

    this.details = details;
    this.name = 'ApiError';
  }
}

/** Submits a new loan to the PartnerHub API. */
export async function createLoan(input: CreateLoanRequest): Promise<LoanResponse> {
  const response = await fetch(`${API_BASE_URL}/partner/loans`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const error: ApiErrorResponse = await response.json();
    throw new ApiError(error);
  }

  return response.json();
}
