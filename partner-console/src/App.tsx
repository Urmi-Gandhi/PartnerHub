import { useState } from 'react';
import Header from './components/Header';
import LoanTable from './components/LoanTable';
import LoanDetails from './components/LoanDetails';
import AddLoanForm from './components/AddLoanForm';
import { loans } from './data/loans';
import type { Loan } from './data/loans';
import type { LoanResponse } from './types/loan.types';
import './App.css';

function App() {
  const [status, setStatus] = useState('All');
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [showAddLoan, setShowAddLoan] = useState(false);
  const [createdLoans, setCreatedLoans] = useState<Loan[]>([]);

  const allLoans = [...createdLoans, ...loans];

  const filteredLoans =
    status === 'All' ? allLoans : allLoans.filter((loan) => loan.status === status);

  /** Adds a newly created loan to the loan table. */
  function handleLoanCreated(loan: LoanResponse) {
    setCreatedLoans((previous) => [loan, ...previous]);
    setStatus('All');
  }

  return (
    <div>
      <Header title="PartnerHub" subtitle="Partner Console" />

      {showAddLoan ? (
        <AddLoanForm onLoanCreated={handleLoanCreated} onCancel={() => setShowAddLoan(false)} />
      ) : selectedLoan ? (
        <LoanDetails loan={selectedLoan} onBack={() => setSelectedLoan(null)} />
      ) : (
        <>
          <h2>Partner Loans</h2>

          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Disbursed">Disbursed</option>
            <option value="Completed">Completed</option>
            <option value="Failed">Failed</option>
          </select>

          <button className="add-loan-button" onClick={() => setShowAddLoan(true)}>
            + Add Loan
          </button>

          <LoanTable loans={filteredLoans} onSelectLoan={setSelectedLoan} />
        </>
      )}
    </div>
  );
}

export default App;
