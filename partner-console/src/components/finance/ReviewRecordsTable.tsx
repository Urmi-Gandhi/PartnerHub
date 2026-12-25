import type { ReconciliationRecordResponse } from '../../types/finance.types';

import { formatCurrency } from '../../utils/currency';

interface ReviewRecordsTableProps {
  records: ReconciliationRecordResponse[];
  onResolve: (record: ReconciliationRecordResponse) => void;
}

/** Displays reconciliation exceptions and their review status. */
export default function ReviewRecordsTable({ records, onResolve }: ReviewRecordsTableProps) {
  return (
    <div className="finance-table-wrapper">
      <table className="finance-table finance-review-table">
        <thead>
          <tr>
            <th>Row</th>
            <th>UTR</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Mismatch reason</th>
            <th>Review status</th>
            <th>Action / Resolution</th>
          </tr>
        </thead>

        <tbody>
          {records.map((record) => (
            <tr key={record.id}>
              <td>{record.rowNumber}</td>

              <td>{record.utr ?? '—'}</td>

              <td>{record.amount === null ? '—' : formatCurrency(record.amount)}</td>

              <td>
                <span className={`finance-status finance-status-${record.status.toLowerCase()}`}>
                  {record.status}
                </span>
              </td>

              <td>{record.mismatchReason ?? '—'}</td>

              <td>
                <span
                  className={`finance-status finance-status-${record.reviewStatus.toLowerCase()}`}
                >
                  {record.reviewStatus}
                </span>
              </td>

              <td>
                {record.reviewStatus === 'Pending' ? (
                  <button
                    type="button"
                    aria-label={`Resolve reconciliation row ${record.rowNumber}`}
                    onClick={() => onResolve(record)}
                  >
                    Resolve
                  </button>
                ) : (
                  <details className="finance-resolution-details">
                    <summary>View resolution</summary>

                    <p>{record.resolutionNote ?? '—'}</p>

                    <div>
                      <strong>Resolved by:</strong>
                      <span>{record.resolvedBy ?? '—'}</span>
                    </div>

                    <div>
                      <strong>Resolved at:</strong>

                      <span>
                        {record.resolvedAt ? new Date(record.resolvedAt).toLocaleString() : '—'}
                      </span>
                    </div>
                  </details>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
