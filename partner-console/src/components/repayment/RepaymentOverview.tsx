import type { EmiResponse, AllocationSummary } from '../../types/repayment.types';

import { formatCurrency } from '../../utils/currency';

interface RepaymentOverviewProps {
  emis: EmiResponse[];
  summary: AllocationSummary;
}

/** Displays repayment totals and EMI completion progress. */
export default function RepaymentOverview({ emis, summary }: RepaymentOverviewProps) {
  const totalDue = emis.reduce((total, emi) => total + emi.totalDue, 0);

  const totalOutstanding = emis.reduce((total, emi) => total + emi.totalOutstanding, 0);

  const paidEmis = emis.filter((emi) => emi.status === 'Paid').length;

  const progress = emis.length > 0 ? (paidEmis / emis.length) * 100 : 0;

  return (
    <section className="repayment-section">
      <h2>Repayment Overview</h2>

      <div className="repayment-summary-grid">
        <div className="repayment-summary-card">
          <span>Total Repayment Due</span>
          <strong>{formatCurrency(totalDue)}</strong>
        </div>

        <div className="repayment-summary-card">
          <span>Total Received</span>
          <strong>{formatCurrency(summary.total)}</strong>
        </div>

        <div className="repayment-summary-card">
          <span>Total Outstanding</span>
          <strong>{formatCurrency(totalOutstanding)}</strong>
        </div>

        <div className="repayment-summary-card">
          <span>EMIs Paid</span>
          <strong>
            {paidEmis} / {emis.length}
          </strong>
        </div>
      </div>

      <div className="repayment-progress">
        <label htmlFor="emi-progress">EMI Completion: {progress.toFixed(1)}%</label>

        <progress id="emi-progress" value={progress} max={100} />
      </div>
    </section>
  );
}
