import type { LoanResponse, LenderSplitResponse } from '../types/loan.types';
import { formatCurrency } from '../utils/currency';

interface LoanDetailsProps {
  loan: LoanResponse;
  lenderSplit: LenderSplitResponse;
}

export default function LoanDetails({ loan, lenderSplit }: LoanDetailsProps) {
  return (
    <div className="loan-details">
      <section className="loan-details-card">
        <h2>Loan Details</h2>

        <div className="loan-details-grid">
          <div>
            <label>Loan Reference</label>
            <strong>{loan.partnerLoanRef || loan.id}</strong>
          </div>

          <div>
            <label>Borrower</label>
            <strong>{loan.borrowerName}</strong>
          </div>

          <div>
            <label>Loan Amount</label>
            <strong>{formatCurrency(loan.amount)}</strong>
          </div>

          <div>
            <label>Interest Rate</label>
            <strong>{loan.interestRate}%</strong>
          </div>

          <div>
            <label>Tenure</label>
            <strong>{loan.tenure} months</strong>
          </div>

          <div>
            <label>Status</label>
            <strong>{loan.status}</strong>
          </div>

          <div>
            <label>Created At</label>
            <strong>{new Date(loan.createdAt).toLocaleString('en-IN')}</strong>
          </div>

          <div>
            <label>Loan ID</label>
            <strong>{loan.id}</strong>
          </div>
        </div>
      </section>

      <section className="loan-details-card">
        <h2>Lender Contributions</h2>

        <div className="lender-split-bar">
          <div
            className="lender-bank-bar"
            style={{
              width: `${lenderSplit.bank.percentage}%`,
            }}
          >
            Bank {lenderSplit.bank.percentage}%
          </div>

          <div
            className="lender-nbfc-bar"
            style={{
              width: `${lenderSplit.nbfc.percentage}%`,
            }}
          >
            NBFC {lenderSplit.nbfc.percentage}%
          </div>
        </div>

        <div className="lender-contributions">
          <div className="lender-contribution">
            <label>Bank ({lenderSplit.bank.percentage}%)</label>

            <h3>{formatCurrency(lenderSplit.bank.amount)}</h3>
          </div>

          <div className="lender-contribution">
            <label>NBFC ({lenderSplit.nbfc.percentage}%)</label>

            <h3>{formatCurrency(lenderSplit.nbfc.amount)}</h3>
          </div>
        </div>
      </section>

      <section className="loan-details-card">
        <h2>Repayment History</h2>
        <p>Repayment integration is pending.</p>
      </section>
    </div>
  );
}
