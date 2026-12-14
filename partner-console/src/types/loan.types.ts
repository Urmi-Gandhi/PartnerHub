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
