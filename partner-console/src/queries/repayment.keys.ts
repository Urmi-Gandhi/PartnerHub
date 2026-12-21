export const repaymentKeys = {
  all: ['repayments'] as const,

  loan: (loanId: string) => [...repaymentKeys.all, loanId] as const,

  emis: (loanId: string) => [...repaymentKeys.loan(loanId), 'emis'] as const,

  collections: (loanId: string) => [...repaymentKeys.loan(loanId), 'collections'] as const,

  payments: (loanId: string) => [...repaymentKeys.loan(loanId), 'payments'] as const,

  allocations: (loanId: string) => [...repaymentKeys.loan(loanId), 'allocations'] as const,
};
