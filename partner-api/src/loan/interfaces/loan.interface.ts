export type LoanStatus = 'Pending' | 'Disbursed' | 'Completed' | 'Failed';

/** Represents a loan stored in PartnerHub. */
export interface Loan {
  id: string;
  partnerId: string;
  borrowerName: string;

  /** Loan amount in paise. */
  amount: number;

  /** Annual interest rate in percentage. */
  interestRate: number;

  /** Loan tenure in months. */
  tenure: number;

  status: LoanStatus;
  createdAt: string;
}

/** Represents the input required to create a loan. */
export interface CreateLoanInput {
  partnerId: string;
  borrowerName: string;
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
