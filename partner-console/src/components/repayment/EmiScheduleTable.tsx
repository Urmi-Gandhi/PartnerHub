import type { EmiResponse } from '../../types/repayment.types';
import { formatCurrency } from '../../utils/currency';

interface EmiScheduleTableProps {
  emis: EmiResponse[];
}

/** Displays the EMI schedule and outstanding balances. */
export default function EmiScheduleTable({ emis }: EmiScheduleTableProps) {
  if (emis.length === 0) {
    return <p>No EMI schedule available.</p>;
  }

  return (
    <div className="repayment-table-wrapper">
      <table className="repayment-table">
        <thead>
          <tr>
            <th>EMI No.</th>
            <th>Due Date</th>
            <th>Principal</th>
            <th>Interest</th>
            <th>Penalty</th>
            <th>Total Due</th>
            <th>Outstanding</th>
            <th>Status</th>
          </tr>
        </thead>

        <tbody>
          {emis.map((emi) => (
            <tr key={emi.id}>
              <td>{emi.installmentNumber}</td>
              <td>{emi.dueDate}</td>
              <td>{formatCurrency(emi.principalDue)}</td>
              <td>{formatCurrency(emi.interestDue)}</td>
              <td>{formatCurrency(emi.penaltyDue)}</td>
              <td>{formatCurrency(emi.totalDue)}</td>
              <td>{formatCurrency(emi.totalOutstanding)}</td>
              <td>
                <span className={`repayment-status ${emi.status.toLowerCase()}`}>{emi.status}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
