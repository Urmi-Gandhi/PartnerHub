import { useQuery } from '@tanstack/react-query';

import { getSettlements, getReconciliationBatch, getReviewRecords } from '../services/finance.api';

import { financeKeys } from '../queries/finance.keys';

import type { ReconciliationReviewQuery } from '../types/finance.types';

/** Fetches lender-wise settlement records. */
export function useSettlementsQuery() {
  return useQuery({
    queryKey: financeKeys.settlements(),
    queryFn: getSettlements,
  });
}

/** Polls reconciliation progress until the batch finishes. */
export function useReconciliationBatchQuery(batchId: string) {
  return useQuery({
    queryKey: financeKeys.batch(batchId),

    queryFn: () => getReconciliationBatch(batchId),

    enabled: Boolean(batchId),

    refetchInterval: (query) => {
      if (query.state.status === 'error') {
        return false;
      }

      const status = query.state.data?.status;

      if (status === 'Completed' || status === 'Failed') {
        return false;
      }

      return 2000;
    },
  });
}

/** Fetches paginated review records for a completed batch. */
export function useReviewRecordsQuery(
  batchId: string,
  query: ReconciliationReviewQuery,
  enabled = true,
) {
  return useQuery({
    queryKey: financeKeys.reviewRecords(batchId, query),

    queryFn: () => getReviewRecords(batchId, query),

    enabled: Boolean(batchId) && enabled,
  });
}
