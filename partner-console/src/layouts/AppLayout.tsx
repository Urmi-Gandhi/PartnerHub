import { Outlet } from 'react-router-dom';
import Header from '../components/Header';
import Navigation from '../components/Navigation';
import LoanProvider from '../context/LoanProvider';

export default function AppLayout() {
  return (
    <LoanProvider>
      <Header title="PartnerHub" subtitle="Co-lending Platform" />

      <Navigation />

      <main className="page-content">
        <Outlet />
      </main>
    </LoanProvider>
  );
}
