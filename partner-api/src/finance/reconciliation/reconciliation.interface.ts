import type {
  ReconciliationRecordStatus,
  ReconciliationMismatchReason,
} from './reconciliation.enums.js';

export interface BankStatementRow {
  utr: string;
  amount: string;
}

export interface ParsedBankStatementRow {
  rowNumber: number;
  utr: string;
  amount: number;
  rawData: Record<string, string>;
}

export interface ReconciliationMatchResult {
  paymentId: string | null;
  status: ReconciliationRecordStatus;
  mismatchReason: ReconciliationMismatchReason | null;
}

export interface ReconciliationJobData {
  batchId: string;
  filePath: string;
}

export interface ReconciliationJobResult {
  batchId: string;
  totalRows: number;
  matchedRows: number;
  unmatchedRows: number;
  invalidRows: number;
}

export interface ReconciliationReviewJobData {
  batchId: string;
  recordId: string;
}
