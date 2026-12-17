/** Request sent to the bank to initiate disbursement. */
export interface BankDisbursementRequest {
  disbursementId: string;
  loanId: string;
  amount: number;
}

/** Acknowledgement returned by the bank. */
export interface BankDisbursementResponse {
  message: string;
  data: BankDisbursementRequest;
}
