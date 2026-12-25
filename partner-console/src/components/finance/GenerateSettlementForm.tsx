import { useState } from 'react';
import type { FormEvent } from 'react';

import { useGenerateSettlementMutation } from '../../hooks/useFinanceMutations';

import { getPreviousUtcDate } from '../../utils/finance-date';

/** Queues settlement generation for a completed UTC date. */
export default function GenerateSettlementForm() {
  const latestDate = getPreviousUtcDate();

  const [settlementDate, setSettlementDate] = useState(latestDate);

  const mutation = useGenerateSettlementMutation();

  /** Submits the selected settlement date. */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!settlementDate || settlementDate > latestDate) {
      return;
    }

    mutation.mutate({
      settlementDate,
    });
  }

  return (
    <section className="finance-card">
      <h3>Generate settlement</h3>

      <p className="finance-muted">Queue settlement calculation for a completed UTC date.</p>

      <form className="finance-inline-form" onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="settlement-generation-date">Settlement date (UTC)</label>

          <input
            id="settlement-generation-date"
            type="date"
            value={settlementDate}
            max={latestDate}
            required
            disabled={mutation.isPending}
            onChange={(event) => {
              setSettlementDate(event.target.value);
              mutation.reset();
            }}
          />
        </div>

        <button
          type="submit"
          disabled={mutation.isPending || !settlementDate || settlementDate > latestDate}
        >
          {mutation.isPending ? 'Queuing...' : 'Generate settlement'}
        </button>
      </form>

      {mutation.isError && (
        <div className="form-error" role="alert">
          {mutation.error.message}
        </div>
      )}

      {mutation.isSuccess && (
        <div className="form-success" role="status">
          <p>Settlement generation queued for {mutation.data.settlementDate}.</p>

          <p>Refresh the settlement list after the background job completes.</p>
        </div>
      )}
    </section>
  );
}
