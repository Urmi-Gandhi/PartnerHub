import { useSearchParams } from 'react-router-dom';

import SettlementsDashboard from '../components/finance/SettlementsDashboard';

import ReconciliationDashboard from '../components/finance/ReconciliationDashboard';

import '../components/finance/finance.css';

type FinanceSection = 'settlements' | 'reconciliation';

/** Displays finance settlement and reconciliation sections. */
export default function SettlementsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const activeSection: FinanceSection =
    searchParams.get('section') === 'reconciliation' ||
    (!searchParams.has('section') && searchParams.has('batchId'))
      ? 'reconciliation'
      : 'settlements';

  /** Updates the selected finance section in the URL. */
  function handleSectionChange(section: FinanceSection) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);

      next.set('section', section);

      return next;
    });
  }

  return (
    <div className="finance-page">
      <h2>Settlements &amp; Recon</h2>

      <nav className="finance-tabs" aria-label="Finance sections">
        <button
          type="button"
          aria-pressed={activeSection === 'settlements'}
          className={activeSection === 'settlements' ? 'active' : ''}
          onClick={() => handleSectionChange('settlements')}
        >
          Settlements
        </button>

        <button
          type="button"
          aria-pressed={activeSection === 'reconciliation'}
          className={activeSection === 'reconciliation' ? 'active' : ''}
          onClick={() => handleSectionChange('reconciliation')}
        >
          Reconciliation
        </button>
      </nav>

      {activeSection === 'settlements' && <SettlementsDashboard />}

      {activeSection === 'reconciliation' && <ReconciliationDashboard />}
    </div>
  );
}
