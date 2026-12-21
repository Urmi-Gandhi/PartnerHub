import { useQuery } from '@tanstack/react-query';

import { getEmis, getCollections, getPayments, getAllocations } from '../services/repayment.api';

import { repaymentKeys } from '../queries/repayment.keys';

/** Fetches repayment details for a loan in parallel. */
export function useRepaymentQueries(loanId: string) {
  const emisQuery = useQuery({
    queryKey: repaymentKeys.emis(loanId),
    queryFn: () => getEmis(loanId),
    enabled: Boolean(loanId),
  });

  const collectionsQuery = useQuery({
    queryKey: repaymentKeys.collections(loanId),
    queryFn: () => getCollections(loanId),
    enabled: Boolean(loanId),
  });

  const paymentsQuery = useQuery({
    queryKey: repaymentKeys.payments(loanId),
    queryFn: () => getPayments(loanId),
    enabled: Boolean(loanId),
  });

  const allocationsQuery = useQuery({
    queryKey: repaymentKeys.allocations(loanId),
    queryFn: () => getAllocations(loanId),
    enabled: Boolean(loanId),
  });

  return {
    emisQuery,
    collectionsQuery,
    paymentsQuery,
    allocationsQuery,
  };
}
