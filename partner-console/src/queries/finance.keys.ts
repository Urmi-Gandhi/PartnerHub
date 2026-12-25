import type { ReconciliationReviewQuery } from '../types/finance.types';

export const financeKeys = {
  all: ['finance'] as const,

  settlements: () => [...financeKeys.all, 'settlements'] as const,

  reconciliation: () => [...financeKeys.all, 'reconciliation'] as const,

  batch: (batchId: string) => [...financeKeys.reconciliation(), batchId] as const,

  reviews: (batchId: string) => [...financeKeys.batch(batchId), 'reviews'] as const,

  reviewRecords: (batchId: string, query: ReconciliationReviewQuery) =>
    [...financeKeys.reviews(batchId), query] as const,
};
