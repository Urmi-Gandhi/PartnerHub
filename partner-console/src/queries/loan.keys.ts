import type { GetLoansQuery } from '../types/loan.types';

/** Centralized cache keys for loan-related queries. */
export const loanKeys = {
  all: ['loans'] as const,

  lists: () => [...loanKeys.all, 'list'] as const,

  list: (query: GetLoansQuery) => [...loanKeys.lists(), query] as const,

  details: () => [...loanKeys.all, 'detail'] as const,

  detail: (id: string) => [...loanKeys.details(), id] as const,

  lenderSplit: (id: string) => [...loanKeys.detail(id), 'lender-split'] as const,
};
