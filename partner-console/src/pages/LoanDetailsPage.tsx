import { useParams, useNavigate } from 'react-router-dom';
import LoanDetails from '../components/LoanDetails';
import { useLoans } from '../hooks/useLoans';

export default function LoanDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { loans } = useLoans();

  const loan = loans.find((item) => item.id === id);

  if (!loan) {
    return (
      <div>
        <h2>Loan not found</h2>

        <button onClick={() => navigate('/loans')}>Back to Loans</button>
      </div>
    );
  }

  return <LoanDetails loan={loan} onBack={() => navigate('/loans')} />;
}
