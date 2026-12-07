export interface Emi {
  id: string;
  loanId: string;
  paymentAmount: number;
  outstandingPenalty: number;
  outstandingInterest: number;
  outstandingPrincipal: number;
}

/** Mock EMI payment records with amounts in paise. */
export const emis: Emi[] = [
  {
    id: 'EMI001',
    loanId: 'LN001',
    paymentAmount: 2500000,
    outstandingPenalty: 0,
    outstandingInterest: 500000,
    outstandingPrincipal: 2000000,
  },
  {
    id: 'EMI002',
    loanId: 'LN001',
    paymentAmount: 2500000,
    outstandingPenalty: 100000,
    outstandingInterest: 400000,
    outstandingPrincipal: 2000000,
  },
  {
    id: 'EMI003',
    loanId: 'LN005',
    paymentAmount: 1500000,
    outstandingPenalty: 0,
    outstandingInterest: 300000,
    outstandingPrincipal: 1200000,
  },
];
