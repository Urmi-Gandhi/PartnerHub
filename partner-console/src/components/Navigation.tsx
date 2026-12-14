import { NavLink } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function Navigation() {
  const { user, logout } = useAuth();

  return (
    <nav className="navigation">
      <div className="nav-links">
        <NavLink to="/loans" end>
          Loans
        </NavLink>

        {user?.role === 'OPS' && <NavLink to="/loans/new">Add Loan</NavLink>}

        {user?.role === 'FINANCE' && <NavLink to="/settlements">Settlements</NavLink>}
      </div>

      <div className="nav-user">
        <span>
          {user?.name} ({user?.role})
        </span>

        <button onClick={logout}>Logout</button>
      </div>
    </nav>
  );
}
