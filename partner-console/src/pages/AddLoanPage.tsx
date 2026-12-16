import { useNavigate } from 'react-router-dom';
import AddLoanForm from '../components/AddLoanForm';

export default function AddLoanPage() {
  const navigate = useNavigate();

  /** Returns to the refreshed loans list after creation. */
  const handleLoanCreated = () => {
    navigate('/loans');
  };

  return <AddLoanForm onLoanCreated={handleLoanCreated} onCancel={() => navigate('/loans')} />;
}
