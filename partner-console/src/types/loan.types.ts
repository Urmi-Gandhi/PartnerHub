export interface CreateLoanRequest {
  partnerId: string;
  partnerLoanRef: string;
  borrowerName: string;
  borrowerPan: string;
  amount: number;
  tenure: number;
  rate: number;
}

export interface LoanResponse {
  id: string;
  partnerId: string;
  partnerLoanRef: string | null;
  borrowerName: string;
  amount: number;
  interestRate: number;
  tenure: number;
  status: LoanStatus;
  createdAt: string;
}

export interface ApiErrorResponse {
  errorCode: string;
  message: string | string[];
  correlationId: string;
}

export type FormStatus = 'idle' | 'submitting' | 'success' | 'error';

export interface GetLoansQuery {
  page?: number;
  limit?: number;
  status?: LoanStatus;
  search?: string;
  partnerId?: string;
}

export interface LenderContribution {
  percentage: number;
  amount: number;
}

export interface LenderSplitResponse {
  loanId: string;
  totalAmount: number;
  bank: LenderContribution;
  nbfc: LenderContribution;
}

export type LoanStatus =
  'BOOKED' | 'DISBURSEMENT_PENDING' | 'DISBURSED' | 'DISBURSE_FAILED' | 'COMPLETED';
