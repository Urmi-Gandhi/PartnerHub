import type { SettlementResponse } from '../../types/finance.types';

import type { LenderType } from '../../types/repayment.types';

import { formatCurrency } from '../../utils/currency';

interface SettlementSummaryProps {
  settlements: SettlementResponse[];
}

interface SettlementTotals {
  principal: number;
  interest: number;
}

/** Displays overall and lender-wise settlement totals. */
export default function SettlementSummary({ settlements }: SettlementSummaryProps) {
  const totals = settlements.reduce<SettlementTotals>(
    (result, settlement) => ({
      principal: result.principal + settlement.principalAmount,
      interest: result.interest + settlement.interestAmount,
    }),
    {
      principal: 0,
      interest: 0,
    },
  );

  const lenderTotals = settlements.reduce<Record<LenderType, SettlementTotals>>(
    (result, settlement) => {
      const lender = result[settlement.lenderType];

      lender.principal += settlement.principalAmount;
      lender.interest += settlement.interestAmount;

      return result;
    },
    {
      Bank: {
        principal: 0,
        interest: 0,
      },
      NBFC: {
        principal: 0,
        interest: 0,
      },
    },
  );

  const lenders: LenderType[] = ['Bank', 'NBFC'];

  return (
    <>
      <div className="finance-summary-grid">
        <div className="finance-summary-card">
          <span>Total principal</span>
          <strong>{formatCurrency(totals.principal)}</strong>
        </div>

        <div className="finance-summary-card">
          <span>Total interest</span>
          <strong>{formatCurrency(totals.interest)}</strong>
        </div>

        <div className="finance-summary-card">
          <span>Total settlement</span>
          <strong>{formatCurrency(totals.principal + totals.interest)}</strong>
        </div>
      </div>

      <section className="finance-card">
        <h3>Lender-wise summary</h3>

        <div className="finance-table-wrapper">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Lender</th>
                <th>Principal</th>
                <th>Interest</th>
                <th>Total</th>
              </tr>
            </thead>

            <tbody>
              {lenders.map((lender) => {
                const total = lenderTotals[lender];

                return (
                  <tr key={lender}>
                    <td>{lender}</td>

                    <td>{formatCurrency(total.principal)}</td>

                    <td>{formatCurrency(total.interest)}</td>

                    <td>{formatCurrency(total.principal + total.interest)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
