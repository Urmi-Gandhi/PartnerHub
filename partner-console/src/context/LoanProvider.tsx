import { useState } from 'react';
import type { ReactNode } from 'react';
import { LoanContext } from './loan.context';
import { loans as mockLoans } from '../data/loans';
import type { Loan } from '../data/loans';

export default function LoanProvider({ children }: { children: ReactNode }) {
  const [loans, setLoans] = useState<Loan[]>(mockLoans);

  /** Adds a newly created loan to the local list. */
  function addLoan(loan: Loan): void {
    setLoans((previous) => [loan, ...previous]);
  }

  return <LoanContext.Provider value={{ loans, addLoan }}>{children}</LoanContext.Provider>;
}
