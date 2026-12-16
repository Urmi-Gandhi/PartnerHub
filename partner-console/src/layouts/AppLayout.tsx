import { Outlet } from 'react-router-dom';
import Header from '../components/Header';
import Navigation from '../components/Navigation';

export default function AppLayout() {
  return (
    <>
      <Header title="PartnerHub" subtitle="Co-lending Platform" />

      <Navigation />

      <main className="page-content">
        <Outlet />
      </main>
    </>
  );
}
