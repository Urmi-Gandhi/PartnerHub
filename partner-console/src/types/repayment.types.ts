export type EmiStatus = 'Pending' | 'PartiallyPaid' | 'Paid';

export type CollectionStatus = 'Pending' | 'PartiallyPaid' | 'Completed' | 'Failed';

export type PaymentStatus = 'Pending' | 'Success' | 'Failed';

export type PaymentMethod = 'UPI' | 'AutoNEFT';

export type AllocationComponent = 'Penalty' | 'Interest' | 'Principal';

export type LenderType = 'Bank' | 'NBFC';

export interface EmiResponse {
  id: string;
  loanId: string;
  installmentNumber: number;
  dueDate: string;
  principalDue: number;
  interestDue: number;
  penaltyDue: number;
  outstandingPrincipal: number;
  outstandingInterest: number;
  outstandingPenalty: number;
  totalDue: number;
  totalOutstanding: number;
  status: EmiStatus;
}

export interface LoanCollectionResponse {
  id: string;
  emiId: string;
  installmentNumber: number;
  paymentMethod: PaymentMethod;
  expectedAmount: number;
  receivedAmount: number;
  reference: string;
  paymentLink: string | null;
  status: CollectionStatus;
}

export interface PaymentResponse {
  id: string;
  loanId: string;
  emiId: string | null;
  collectionId: string | null;
  installmentNumber: number | null;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionReference: string | null;
  status: PaymentStatus;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface AllocationResponse {
  id: string;
  paymentId: string;
  component: AllocationComponent;
  lenderType: LenderType;
  amount: number;
}

export interface AllocationSummary {
  bank: number;
  nbfc: number;
  total: number;
}

export interface LoanAllocationsResponse {
  allocations: AllocationResponse[];
  summary: AllocationSummary;
}
