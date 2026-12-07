import { useState } from 'react';
import Header from './components/Header';
import LoanTable from './components/LoanTable';
import LoanDetails from './components/LoanDetails';
import { loans } from './data/loans';
import type { Loan } from './data/loans';
import './App.css';

function App() {
  const [status, setStatus] = useState('All');
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);

  const filteredLoans = status === 'All' ? loans : loans.filter((loan) => loan.status === status);

  return (
    <div>
      <Header title="PartnerHub" subtitle="Partner Console" />

      {selectedLoan ? (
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

          <LoanTable loans={filteredLoans} onSelectLoan={setSelectedLoan} />
        </>
      )}
    </div>
  );
}

export default App;
