export interface Loan {
  id: string;
  borrowerName: string;
  /** Loan amount in paise. */
  amount: number;
  status: 'Pending' | 'Disbursed' | 'Completed' | 'Failed';
  interestRate: number;
  tenure: number;
}

export const loans: Loan[] = [
  {
    id: 'LN001',
    borrowerName: 'Rahul Sharma',
    amount: 50000000,
    status: 'Disbursed',
    interestRate: 12,
    tenure: 24,
  },
  {
    id: 'LN002',
    borrowerName: 'Amit Patel',
    amount: 30000000,
    status: 'Pending',
    interestRate: 11,
    tenure: 18,
  },
  {
    id: 'LN003',
    borrowerName: 'Priya Shah',
    amount: 45000000,
    status: 'Completed',
    interestRate: 10,
    tenure: 12,
  },
  {
    id: 'LN004',
    borrowerName: 'Neha Mehta',
    amount: 60000000,
    status: 'Failed',
    interestRate: 13,
    tenure: 36,
  },
  {
    id: 'LN005',
    borrowerName: 'Karan Desai',
    amount: 25000000,
    status: 'Disbursed',
    interestRate: 11.5,
    tenure: 24,
  },
];
