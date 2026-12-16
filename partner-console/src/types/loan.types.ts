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
  status: 'Pending' | 'Disbursed' | 'Completed' | 'Failed';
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
  status?: 'Pending' | 'Disbursed' | 'Completed' | 'Failed';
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
