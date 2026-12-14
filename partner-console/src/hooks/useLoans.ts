import { useContext } from 'react';
import { LoanContext } from '../context/loan.context';

/** Provides access to the shared loan list. */
export function useLoans() {
  const context = useContext(LoanContext);

  if (!context) {
    throw new Error('useLoans must be used within LoanProvider');
  }

  return context;
}
