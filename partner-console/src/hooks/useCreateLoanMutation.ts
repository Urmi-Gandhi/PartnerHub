import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createLoan } from '../services/loan.service';
import { loanKeys } from '../queries/loan.keys';

/** Creates a loan and invalidates cached loan lists. */
export function useCreateLoanMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createLoan,

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: loanKeys.lists(),
      });
    },
  });
}
