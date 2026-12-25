import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  generateSettlement,
  uploadStatement,
  resolveReconciliationRecord,
} from '../services/finance.api';

import { financeKeys } from '../queries/finance.keys';

/** Queues settlement generation. */
export function useGenerateSettlementMutation() {
  return useMutation({
    mutationFn: generateSettlement,
    retry: false,
  });
}

/** Uploads a CSV for asynchronous reconciliation. */
export function useUploadStatementMutation() {
  return useMutation({
    mutationFn: uploadStatement,
    retry: false,
  });
}

/** Resolves a record and refreshes cached review lists. */
export function useResolveRecordMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: resolveReconciliationRecord,

    retry: false,

    onSuccess: async (_response, input) => {
      await queryClient.invalidateQueries({
        queryKey: financeKeys.reviews(input.batchId),
      });
    },
  });
}
