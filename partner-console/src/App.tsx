import { Routes, Route, Navigate } from 'react-router-dom';

import LoginPage from './pages/LoginPage';
import LoansPage from './pages/LoansPage';
import LoanDetailsPage from './pages/LoanDetailsPage';
import AddLoanPage from './pages/AddLoanPage';
import SettlementsPage from './pages/SettlementsPage';
import UnauthorizedPage from './pages/UnauthorizedPage';

import ProtectedRoute from './routes/ProtectedRoute';
import PublicRoute from './routes/PublicRoute';
import AppLayout from './layouts/AppLayout';

import './App.css';

export default function App() {
  return (
    <Routes>
      <Route element={<PublicRoute />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/loans" element={<LoansPage />} />

          <Route path="/loans/:id" element={<LoanDetailsPage />} />

          <Route element={<ProtectedRoute allowedRoles={['OPS']} />}>
            <Route path="/loans/new" element={<AddLoanPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['FINANCE']} />}>
            <Route path="/settlements" element={<SettlementsPage />} />
          </Route>

          <Route path="/unauthorized" element={<UnauthorizedPage />} />
        </Route>
      </Route>

      <Route path="/" element={<Navigate to="/loans" replace />} />

      <Route path="*" element={<Navigate to="/loans" replace />} />
    </Routes>
  );
}
