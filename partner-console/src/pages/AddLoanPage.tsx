import { useNavigate } from 'react-router-dom';
import AddLoanForm from '../components/AddLoanForm';
import { useLoans } from '../hooks/useLoans';

export default function AddLoanPage() {
  const navigate = useNavigate();
  const { addLoan } = useLoans();

  return <AddLoanForm onLoanCreated={addLoan} onCancel={() => navigate('/loans')} />;
}
