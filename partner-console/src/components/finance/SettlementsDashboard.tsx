import { useState } from 'react';

import { useSettlementsQuery } from '../../hooks/useFinanceQueries';

import SettlementSummary from './SettlementSummary';
import SettlementsTable from './SettlementsTable';
import GenerateSettlementForm from './GenerateSettlementForm';

/** Displays settlement totals, history and generation controls. */
export default function SettlementsDashboard() {
  const [selectedDate, setSelectedDate] = useState('');

  const settlementsQuery = useSettlementsQuery();

  const settlements = settlementsQuery.data?.settlements ?? [];

  const filteredSettlements = selectedDate
    ? settlements.filter((settlement) => settlement.settlementDate === selectedDate)
    : settlements;

  return (
    <div className="finance-dashboard">
      <div className="finance-section-heading">
        <div>
          <h3>Lender settlements</h3>

          <p className="finance-muted">Daily principal and interest allocations.</p>
        </div>

        <button
          type="button"
          disabled={settlementsQuery.isFetching}
          onClick={() => {
            void settlementsQuery.refetch();
          }}
        >
          {settlementsQuery.isFetching ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <GenerateSettlementForm />

      <section className="finance-card">
        <div className="finance-inline-form">
          <div className="form-group">
            <label htmlFor="settlement-filter-date">Filter by settlement date</label>

            <input
              id="settlement-filter-date"
              type="date"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
            />
          </div>

          <button
            type="button"
            className="finance-secondary-button"
            disabled={!selectedDate}
            onClick={() => setSelectedDate('')}
          >
            Clear filter
          </button>
        </div>

        <p className="finance-muted">
          {selectedDate
            ? `Showing settlements for ${selectedDate} (UTC)`
            : 'Showing settlements across all dates'}
        </p>
      </section>

      {settlementsQuery.isPending && <p role="status">Loading settlements...</p>}

      {settlementsQuery.isError && (
        <div className="form-error" role="alert">
          {settlementsQuery.error.message}
        </div>
      )}

      {settlementsQuery.data && (
        <>
          <SettlementSummary settlements={filteredSettlements} />

          <SettlementsTable settlements={filteredSettlements} />
        </>
      )}
    </div>
  );
}
