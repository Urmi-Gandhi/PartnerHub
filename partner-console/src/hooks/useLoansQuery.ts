import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getLoans } from '../services/loan.service';
import { loanKeys } from '../queries/loan.keys';
import type { GetLoansQuery } from '../types/loan.types';

/** Fetches and caches paginated loans from the backend. */
export function useLoansQuery(query: GetLoansQuery) {
  return useQuery({
    queryKey: loanKeys.list(query),
    queryFn: () => getLoans(query),
    placeholderData: keepPreviousData,
  });
}
