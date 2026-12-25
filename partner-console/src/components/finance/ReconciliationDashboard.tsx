import { useSearchParams } from 'react-router-dom';

import { useReconciliationBatchQuery } from '../../hooks/useFinanceQueries';

import StatementUploadForm from './StatementUploadForm';
import ReconciliationBatchLookup from './ReconciliationBatchLookup';
import ReconciliationBatchSummary from './ReconciliationBatchSummary';
import ReviewRecordsSection from './ReviewRecordsSection';

/** Manages bank statement uploads and batch monitoring. */
export default function ReconciliationDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();

  const batchId = searchParams.get('batchId') ?? '';

  const batchQuery = useReconciliationBatchQuery(batchId);

  const batch = batchQuery.data;

  const isProcessing = batch?.status === 'Pending' || batch?.status === 'Processing';

  /** Opens a reconciliation batch using its ID. */
  function handleBatchSelected(selectedBatchId: string) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);

      next.set('batchId', selectedBatchId);

      return next;
    });
  }

  /** Clears the currently selected batch. */
  function handleClearBatch() {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);

      next.delete('batchId');

      return next;
    });
  }

  return (
    <div className="finance-dashboard">
      <div className="finance-section-heading">
        <div>
          <h3>Bank statement reconciliation</h3>

          <p className="finance-muted">
            Match bank statement transactions against recorded payments.
          </p>
        </div>
      </div>

      <StatementUploadForm onBatchCreated={handleBatchSelected} disabled={isProcessing} />

      <ReconciliationBatchLookup onBatchSelected={handleBatchSelected} disabled={isProcessing} />

      {batchId && (
        <>
          <div className="finance-section-heading">
            <h3>Selected batch</h3>

            <div className="finance-actions">
              <button
                type="button"
                disabled={batchQuery.isFetching}
                onClick={() => {
                  void batchQuery.refetch();
                }}
              >
                {batchQuery.isFetching ? 'Refreshing...' : 'Refresh'}
              </button>

              <button
                type="button"
                className="finance-secondary-button"
                disabled={isProcessing}
                onClick={handleClearBatch}
              >
                Clear batch
              </button>
            </div>
          </div>

          {batchQuery.isPending && <p role="status">Loading reconciliation batch...</p>}

          {batchQuery.isError && (
            <div className="form-error" role="alert">
              {batchQuery.error.message}
            </div>
          )}

          {batch && <ReconciliationBatchSummary batch={batch} />}

          {batch?.status === 'Completed' && (
            <ReviewRecordsSection key={batch.id} batchId={batch.id} />
          )}
        </>
      )}
    </div>
  );
}
