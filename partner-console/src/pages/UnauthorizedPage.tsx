import { Link } from 'react-router-dom';

export default function UnauthorizedPage() {
  return (
    <div className="access-denied">
      <h1>403</h1>
      <h2>Access Denied</h2>

      <p>You do not have permission to access this page.</p>

      <Link to="/loans">Back to Loans</Link>
    </div>
  );
}
