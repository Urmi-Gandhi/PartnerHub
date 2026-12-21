import type { LoanAllocationsResponse, PaymentResponse } from '../../types/repayment.types';

import { formatCurrency } from '../../utils/currency';

interface AllocationsTableProps {
  data: LoanAllocationsResponse;
  payments: PaymentResponse[];
}

/** Displays lender totals and individual payment allocations. */
export default function AllocationsTable({ data, payments }: AllocationsTableProps) {
  const { allocations, summary } = data;

  const paymentReferences = new Map(
    payments.map((payment) => [payment.id, payment.transactionReference ?? payment.id]),
  );

  const bankPercentage = summary.total > 0 ? (summary.bank / summary.total) * 100 : 0;

  const nbfcPercentage = summary.total > 0 ? (summary.nbfc / summary.total) * 100 : 0;

  return (
    <div>
      <div className="repayment-summary-grid">
        <div className="repayment-summary-card">
          <span>Bank Repayment</span>
          <strong>{formatCurrency(summary.bank)}</strong>
        </div>

        <div className="repayment-summary-card">
          <span>NBFC Repayment</span>
          <strong>{formatCurrency(summary.nbfc)}</strong>
        </div>

        <div className="repayment-summary-card">
          <span>Total Allocated</span>
          <strong>{formatCurrency(summary.total)}</strong>
        </div>
      </div>

      {summary.total > 0 && (
        <div className="lender-breakdown">
          <div className="lender-breakdown-bar">
            <div className="lender-bank" style={{ width: `${bankPercentage}%` }} />

            <div className="lender-nbfc" style={{ width: `${nbfcPercentage}%` }} />
          </div>

          <div className="lender-breakdown-labels">
            <span>Bank: {bankPercentage.toFixed(2)}%</span>

            <span>NBFC: {nbfcPercentage.toFixed(2)}%</span>
          </div>
        </div>
      )}

      {allocations.length === 0 ? (
        <p>No allocations available.</p>
      ) : (
        <div className="repayment-table-wrapper">
          <table className="repayment-table">
            <thead>
              <tr>
                <th>Transaction Reference</th>
                <th>Component</th>
                <th>Lender</th>
                <th>Amount</th>
              </tr>
            </thead>

            <tbody>
              {allocations.map((allocation) => (
                <tr key={allocation.id}>
                  <td>{paymentReferences.get(allocation.paymentId) ?? allocation.paymentId}</td>
                  <td>{allocation.component}</td>
                  <td>{allocation.lenderType}</td>
                  <td>{formatCurrency(allocation.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
