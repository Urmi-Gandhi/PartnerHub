import type { LoanResponse } from '../types/loan.types';
import { formatCurrency } from '../utils/currency';

interface LoanTableProps {
  loans: LoanResponse[];
  onSelectLoan: (loan: LoanResponse) => void;
}

function LoanTable({ loans, onSelectLoan }: LoanTableProps) {
  return (
    <table>
      <thead>
        <tr>
          <th>Loan Reference</th>
          <th>Borrower</th>
          <th>Loan Amount</th>
          <th>Interest Rate</th>
          <th>Tenure</th>
          <th>Status</th>
        </tr>
      </thead>

      <tbody>
        {loans.map((loan) => (
          <tr key={loan.id} onClick={() => onSelectLoan(loan)}>
            <td title={loan.id}>{loan.partnerLoanRef || loan.id}</td>
            <td>{loan.borrowerName}</td>
            <td>{formatCurrency(loan.amount)}</td>
            <td>{loan.interestRate}%</td>
            <td>{loan.tenure} months</td>
            <td>{loan.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default LoanTable;
