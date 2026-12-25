import type { SettlementResponse } from '../../types/finance.types';

import { formatCurrency } from '../../utils/currency';

interface SettlementsTableProps {
  settlements: SettlementResponse[];
}

/** Displays individual daily lender settlement records. */
export default function SettlementsTable({ settlements }: SettlementsTableProps) {
  return (
    <section className="finance-card">
      <h3>Settlement history</h3>

      {settlements.length === 0 ? (
        <p className="finance-empty">No settlements found for the selected date.</p>
      ) : (
        <div className="finance-table-wrapper">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Settlement date (UTC)</th>
                <th>Lender</th>
                <th>Principal</th>
                <th>Interest</th>
                <th>Total</th>
              </tr>
            </thead>

            <tbody>
              {settlements.map((settlement) => (
                <tr key={settlement.id}>
                  <td>{settlement.settlementDate}</td>

                  <td>{settlement.lenderType}</td>

                  <td>{formatCurrency(settlement.principalAmount)}</td>

                  <td>{formatCurrency(settlement.interestAmount)}</td>

                  <td>{formatCurrency(settlement.principalAmount + settlement.interestAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
