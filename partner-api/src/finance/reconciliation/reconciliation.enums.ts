export enum ReconciliationBatchStatus {
  PENDING = 'Pending',
  PROCESSING = 'Processing',
  COMPLETED = 'Completed',
  FAILED = 'Failed',
}

export enum ReconciliationRecordStatus {
  MATCHED = 'Matched',
  UNMATCHED = 'Unmatched',
  INVALID = 'Invalid',
}

export enum ReconciliationMismatchReason {
  PAYMENT_NOT_FOUND = 'PaymentNotFound',
  AMOUNT_MISMATCH = 'AmountMismatch',
  PAYMENT_NOT_SUCCESSFUL = 'PaymentNotSuccessful',
  DUPLICATE_UTR = 'DuplicateUtr',
  INVALID_ROW = 'InvalidRow',
}

export enum ReconciliationReviewStatus {
  PENDING = 'Pending',
  RESOLVED = 'Resolved',
}
