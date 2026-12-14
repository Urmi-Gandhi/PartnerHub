import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LoanTable from '../components/LoanTable';
import { useLoans } from '../hooks/useLoans';

export default function LoansPage() {
  const { loans } = useLoans();
  const navigate = useNavigate();

  const [status, setStatus] = useState('All');

  const filteredLoans = status === 'All' ? loans : loans.filter((loan) => loan.status === status);

  return (
    <div>
      <h2>Partner Loans</h2>

      <div className="loan-filters">
        <label htmlFor="status">Status: </label>

        <select id="status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="All">All</option>
          <option value="Pending">Pending</option>
          <option value="Disbursed">Disbursed</option>
          <option value="Completed">Completed</option>
          <option value="Failed">Failed</option>
        </select>
      </div>

      <LoanTable loans={filteredLoans} onSelectLoan={(loan) => navigate(`/loans/${loan.id}`)} />
    </div>
  );
}
