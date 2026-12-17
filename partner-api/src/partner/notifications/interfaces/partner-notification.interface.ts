export interface PartnerDisbursementNotification {
  id: string;
  event: 'disbursement.success' | 'disbursement.failed';
  data: {
    loanId: string;
    partnerLoanRef: string | null;
    status: 'DISBURSED' | 'DISBURSE_FAILED';
    amount: number;
    utr: string | null;
  };
  createdAt: string;
}
