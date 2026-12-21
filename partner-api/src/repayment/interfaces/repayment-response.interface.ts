import type { EmiStatus } from '../entities/emi.entity.js';
import type { CollectionStatus } from '../entities/collection.entity.js';
import type { PaymentStatus } from '../entities/payment.entity.js';
import type { AllocationComponent } from '../entities/allocation.entity.js';
import type { LenderType } from '../../loan/entities/lender-share.entity.js';
import type { PaymentMethod } from '../enums/payment-method.enum.js';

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
