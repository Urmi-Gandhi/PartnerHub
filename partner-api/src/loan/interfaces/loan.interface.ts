export type LoanStatus =
  | 'BOOKED'
  | 'DISBURSEMENT_PENDING'
  | 'DISBURSED'
  | 'DISBURSE_FAILED'
  | 'COMPLETED';

/** Represents a loan stored in PartnerHub. */
export interface Loan {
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

/** Represents the input required to create a loan. */
export interface CreateLoanInput {
  partnerId: string;
  partnerLoanRef: string;
  borrowerName: string;
  borrowerPan: string;
  amount: number;
  interestRate: number;
  tenure: number;
}

/** Represents the funding contribution of each lender. */
export interface LenderSplit {
  loanId: string;
  totalAmount: number;
  bank: {
    percentage: number;
    amount: number;
  };
  nbfc: {
    percentage: number;
    amount: number;
  };
}
