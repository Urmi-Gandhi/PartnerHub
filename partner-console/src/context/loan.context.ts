import { createContext } from 'react';
import type { Loan } from '../data/loans';

interface LoanContextValue {
  loans: Loan[];
  addLoan: (loan: Loan) => void;
}

export const LoanContext = createContext<LoanContextValue | undefined>(undefined);
