import type { LenderType } from './repayment.types';

export type ReconciliationBatchStatus = 'Pending' | 'Processing' | 'Completed' | 'Failed';

export type ReconciliationRecordStatus = 'Matched' | 'Unmatched' | 'Invalid';

export type ReconciliationReviewStatus = 'Pending' | 'Resolved';

export type ReconciliationMismatchReason =
  'PaymentNotFound' | 'AmountMismatch' | 'PaymentNotSuccessful' | 'DuplicateUtr' | 'InvalidRow';

export interface SettlementResponse {
  id: string;
  settlementDate: string;
  lenderType: LenderType;
  principalAmount: number;
  interestAmount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SettlementsResponse {
  message: string;
  settlements: SettlementResponse[];
}

export interface GenerateSettlementInput {
  settlementDate: string;
}

export interface GenerateSettlementResponse {
  message: string;
  jobId: string;
  settlementDate: string;
}

export interface ReconciliationBatchResponse {
  id: string;
  fileName: string;
  status: ReconciliationBatchStatus;
  totalRows: number;
  matchedRows: number;
  unmatchedRows: number;
  invalidRows: number;
  failureReason: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReconciliationRecordResponse {
  id: string;
  batchId: string;
  rowNumber: number;
  utr: string | null;
  amount: number | null;
  paymentId: string | null;
  status: ReconciliationRecordStatus;
  mismatchReason: ReconciliationMismatchReason | null;
  rawData: Record<string, string>;
  reviewStatus: ReconciliationReviewStatus;
  resolutionNote: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface UploadStatementResponse {
  message: string;
  batchId: string;
  jobId: string;
  status: ReconciliationBatchStatus;
}

export interface ReconciliationReviewQuery {
  page: number;
  limit: number;
  reviewStatus?: ReconciliationReviewStatus;
}

export interface ReconciliationReviewResponse {
  records: ReconciliationRecordResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ResolveReconciliationInput {
  batchId: string;
  recordId: string;
  resolutionNote: string;
}

export interface ResolveReconciliationResponse {
  message: string;
  record: ReconciliationRecordResponse;
}
