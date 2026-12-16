import { useQuery } from '@tanstack/react-query';
import { getLoanById, getLenderSplit } from '../services/loan.service';
import { loanKeys } from '../queries/loan.keys';

/** Fetches loan details and lender contributions. */
export function useLoanDetailsQuery(id: string) {
  const loanQuery = useQuery({
    queryKey: loanKeys.detail(id),
    queryFn: () => getLoanById(id),
    enabled: Boolean(id),
  });

  const lenderSplitQuery = useQuery({
    queryKey: loanKeys.lenderSplit(id),
    queryFn: () => getLenderSplit(id),
    enabled: Boolean(id),
  });

  return {
    loanQuery,
    lenderSplitQuery,
  };
}
