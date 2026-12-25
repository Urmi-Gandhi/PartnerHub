import type { ReconciliationBatchResponse } from '../../types/finance.types';

interface ReconciliationBatchSummaryProps {
  batch: ReconciliationBatchResponse;
}

/** Displays batch progress and reconciliation results. */
export default function ReconciliationBatchSummary({ batch }: ReconciliationBatchSummaryProps) {
  const isProcessing = batch.status === 'Pending' || batch.status === 'Processing';

  const matchedPercentage = batch.totalRows > 0 ? (batch.matchedRows / batch.totalRows) * 100 : 0;

  const unmatchedPercentage =
    batch.totalRows > 0 ? (batch.unmatchedRows / batch.totalRows) * 100 : 0;

  const invalidPercentage = batch.totalRows > 0 ? (batch.invalidRows / batch.totalRows) * 100 : 0;

  return (
    <section className="finance-card">
      <div className="finance-section-heading">
        <h3>Reconciliation summary</h3>

        <span className={`finance-status finance-status-${batch.status.toLowerCase()}`}>
          {batch.status}
        </span>
      </div>

      <dl className="finance-batch-details">
        <dt>Batch ID</dt>
        <dd>{batch.id}</dd>

        <dt>File name</dt>
        <dd>{batch.fileName}</dd>

        <dt>Created at</dt>
        <dd>{new Date(batch.createdAt).toLocaleString()}</dd>

        <dt>Started at</dt>
        <dd>{batch.startedAt ? new Date(batch.startedAt).toLocaleString() : '—'}</dd>

        <dt>Completed at</dt>
        <dd>{batch.completedAt ? new Date(batch.completedAt).toLocaleString() : '—'}</dd>
      </dl>

      {isProcessing && (
        <div className="finance-processing" role="status">
          <span className="finance-spinner" aria-hidden="true" />

          <span>
            {batch.status === 'Pending'
              ? 'Waiting for reconciliation worker...'
              : 'Processing bank statement...'}{' '}
            Automatically refreshing every 2 seconds.
          </span>
        </div>
      )}

      {batch.status === 'Failed' && (
        <div className="form-error" role="alert">
          {batch.failureReason || 'Reconciliation failed.'}
        </div>
      )}

      <div className="finance-recon-summary-grid">
        <div className="finance-summary-card">
          <span>Total rows processed</span>
          <strong>{batch.totalRows}</strong>
        </div>

        <div className="finance-summary-card">
          <span>Matched</span>
          <strong className="finance-text-success">{batch.matchedRows}</strong>
        </div>

        <div className="finance-summary-card">
          <span>Unmatched</span>
          <strong className="finance-text-warning">{batch.unmatchedRows}</strong>
        </div>

        <div className="finance-summary-card">
          <span>Invalid</span>
          <strong className="finance-text-danger">{batch.invalidRows}</strong>
        </div>
      </div>

      {batch.totalRows > 0 && (
        <div className="finance-result-distribution">
          <h4>Reconciliation result distribution</h4>

          <div
            className="finance-result-bar"
            role="img"
            aria-label={
              `${batch.matchedRows} matched, ` +
              `${batch.unmatchedRows} unmatched, ` +
              `${batch.invalidRows} invalid`
            }
          >
            <div
              className="finance-result-matched"
              style={{
                width: `${matchedPercentage}%`,
              }}
            />

            <div
              className="finance-result-unmatched"
              style={{
                width: `${unmatchedPercentage}%`,
              }}
            />

            <div
              className="finance-result-invalid"
              style={{
                width: `${invalidPercentage}%`,
              }}
            />
          </div>

          <div className="finance-result-legend">
            <span className="finance-text-success">Matched: {matchedPercentage.toFixed(1)}%</span>

            <span className="finance-text-warning">
              Unmatched: {unmatchedPercentage.toFixed(1)}%
            </span>

            <span className="finance-text-danger">Invalid: {invalidPercentage.toFixed(1)}%</span>
          </div>
        </div>
      )}
    </section>
  );
}
