import { useState } from 'react';
import type { FormEvent } from 'react';

interface ReconciliationBatchLookupProps {
  onBatchSelected: (batchId: string) => void;
  disabled?: boolean;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Allows finance users to reopen an existing batch. */
export default function ReconciliationBatchLookup({
  onBatchSelected,
  disabled = false,
}: ReconciliationBatchLookupProps) {
  const [batchId, setBatchId] = useState('');
  const [error, setError] = useState('');

  /** Validates and opens the entered batch ID. */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (disabled) {
      return;
    }

    const value = batchId.trim();

    if (!UUID_PATTERN.test(value)) {
      setError('Please enter a valid batch UUID.');
      return;
    }

    setError('');
    onBatchSelected(value);
  }

  return (
    <section className="finance-card">
      <h3>Open existing batch</h3>

      <p className="finance-muted">Enter a reconciliation batch ID to view its results.</p>

      <form className="finance-inline-form" onSubmit={handleSubmit}>
        <div className="form-group finance-grow">
          <label htmlFor="reconciliation-batch-id">Batch ID</label>

          <input
            id="reconciliation-batch-id"
            type="text"
            value={batchId}
            placeholder="Enter batch UUID"
            disabled={disabled}
            required
            onChange={(event) => {
              setBatchId(event.target.value);
              setError('');
            }}
          />
        </div>

        <button type="submit" disabled={disabled || !batchId.trim()}>
          Open batch
        </button>
      </form>

      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
    </section>
  );
}
