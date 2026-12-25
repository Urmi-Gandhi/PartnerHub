import { apiRequest } from './api.service';

import type {
  SettlementsResponse,
  GenerateSettlementInput,
  GenerateSettlementResponse,
  UploadStatementResponse,
  ReconciliationBatchResponse,
  ReconciliationReviewQuery,
  ReconciliationReviewResponse,
  ResolveReconciliationInput,
  ResolveReconciliationResponse,
} from '../types/finance.types';

/** Retrieves all lender settlement records. */
export function getSettlements(): Promise<SettlementsResponse> {
  return apiRequest<SettlementsResponse>('/finance/settlements');
}

/** Queues settlement generation for a specific date. */
export function generateSettlement(
  input: GenerateSettlementInput,
): Promise<GenerateSettlementResponse> {
  return apiRequest<GenerateSettlementResponse>('/finance/settlements/generate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** Uploads a bank statement for reconciliation. */
export function uploadStatement(file: File): Promise<UploadStatementResponse> {
  const formData = new FormData();

  formData.append('file', file);

  return apiRequest<UploadStatementResponse>('/finance/reconciliation/upload', {
    method: 'POST',
    body: formData,
  });
}

/** Retrieves reconciliation batch status and progress. */
export function getReconciliationBatch(batchId: string): Promise<ReconciliationBatchResponse> {
  return apiRequest<ReconciliationBatchResponse>(`/finance/reconciliation/${batchId}`);
}

/** Retrieves paginated reconciliation review records. */
export function getReviewRecords(
  batchId: string,
  query: ReconciliationReviewQuery,
): Promise<ReconciliationReviewResponse> {
  const params = new URLSearchParams({
    page: String(query.page),
    limit: String(query.limit),
  });

  if (query.reviewStatus) {
    params.set('reviewStatus', query.reviewStatus);
  }

  return apiRequest<ReconciliationReviewResponse>(
    `/finance/reconciliation/${batchId}/review?${params.toString()}`,
  );
}

/** Resolves a reconciliation exception with a finance note. */
export function resolveReconciliationRecord(
  input: ResolveReconciliationInput,
): Promise<ResolveReconciliationResponse> {
  const { batchId, recordId, resolutionNote } = input;

  return apiRequest<ResolveReconciliationResponse>(
    `/finance/reconciliation/${batchId}/records/${recordId}/resolve`,
    {
      method: 'PATCH',
      body: JSON.stringify({ resolutionNote }),
    },
  );
}
