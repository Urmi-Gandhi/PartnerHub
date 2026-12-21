import { useState } from 'react';

import { useRepaymentQueries } from '../../hooks/useRepaymentQueries';

import RepaymentOverview from './RepaymentOverview';
import EmiScheduleTable from './EmiScheduleTable';
import CollectionsTable from './CollectionsTable';
import PaymentsTable from './PaymentsTable';
import AllocationsTable from './AllocationsTable';

import './repayment.css';

interface RepaymentDetailsProps {
  loanId: string;
  onRefreshLoan: () => Promise<void>;
}

type RepaymentTab = 'emis' | 'collections' | 'payments' | 'allocations';

const tabs: { id: RepaymentTab; label: string }[] = [
  { id: 'emis', label: 'EMI Schedule' },
  { id: 'collections', label: 'Collections' },
  { id: 'payments', label: 'Payments' },
  { id: 'allocations', label: 'Allocations' },
];

/** Displays repayment details and manages repayment tabs. */
export default function RepaymentDetails({ loanId, onRefreshLoan }: RepaymentDetailsProps) {
  const [activeTab, setActiveTab] = useState<RepaymentTab>('emis');

  const { emisQuery, collectionsQuery, paymentsQuery, allocationsQuery } =
    useRepaymentQueries(loanId);

  const queries = {
    emis: emisQuery,
    collections: collectionsQuery,
    payments: paymentsQuery,
    allocations: allocationsQuery,
  };

  const activeQuery = queries[activeTab];

  const isRefreshing = Object.values(queries).some((query) => query.isFetching);

  /** Refreshes repayment details and the parent loan status. */
  async function refreshRepayments() {
    await Promise.all([
      emisQuery.refetch(),
      collectionsQuery.refetch(),
      paymentsQuery.refetch(),
      allocationsQuery.refetch(),
      onRefreshLoan(),
    ]);
  }

  return (
    <section className="repayment-section">
      <div className="repayment-header">
        <h2>Repayment Details</h2>

        <button
          type="button"
          className="repayment-refresh-button"
          onClick={refreshRepayments}
          disabled={isRefreshing}
        >
          {isRefreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {emisQuery.isPending || allocationsQuery.isPending ? (
        <p>Loading repayment overview...</p>
      ) : emisQuery.isError || allocationsQuery.isError ? (
        <p className="repayment-error" role="alert">
          Unable to load repayment overview.
        </p>
      ) : emisQuery.data && allocationsQuery.data ? (
        <RepaymentOverview emis={emisQuery.data} summary={allocationsQuery.data.summary} />
      ) : null}

      <div className="repayment-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`repayment-tab ${activeTab === tab.id ? 'active' : ''}`}
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="repayment-tab-content">
        {activeQuery.isPending ? (
          <p>Loading repayment information...</p>
        ) : activeQuery.isError ? (
          <div className="repayment-error" role="alert">
            <p>Unable to load {activeTab}.</p>

            <button
              type="button"
              onClick={() => activeQuery.refetch()}
              disabled={activeQuery.isFetching}
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'emis' && <EmiScheduleTable emis={emisQuery.data ?? []} />}

            {activeTab === 'collections' && (
              <CollectionsTable collections={collectionsQuery.data ?? []} />
            )}

            {activeTab === 'payments' && <PaymentsTable payments={paymentsQuery.data ?? []} />}

            {activeTab === 'allocations' && allocationsQuery.data && (
              <AllocationsTable data={allocationsQuery.data} payments={paymentsQuery.data ?? []} />
            )}
          </>
        )}
      </div>
    </section>
  );
}
