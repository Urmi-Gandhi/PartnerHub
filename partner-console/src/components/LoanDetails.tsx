import type { Loan } from '../data/loans';
import { formatCurrency } from '../utils/currency';
import { allocatePayment } from '../../../src/modules/allocation/allocation';
import { emis } from '../data/emis';

interface LoanDetailsProps {
  loan: Loan;
  onBack: () => void;
}

function LoanDetails({ loan, onBack }: LoanDetailsProps) {
  const loanEmis = emis.filter((emi) => emi.loanId === loan.id);

  const emiAllocations = loanEmis.map((emi) => ({
    emiId: emi.id,
    paymentAmount: emi.paymentAmount,
    allocation: allocatePayment({
      paymentAmount: emi.paymentAmount,
      outstandingPenalty: emi.outstandingPenalty,
      outstandingInterest: emi.outstandingInterest,
      outstandingPrincipal: emi.outstandingPrincipal,
    }),
  }));
  console.log(emiAllocations);
  return (
    <div className="loan-details">
      <button onClick={onBack}>Back to Loans</button>

      <h2>Loan Details - {loan.id}</h2>

      <p>Borrower: {loan.borrowerName}</p>
      <p>Loan Amount: {formatCurrency(loan.amount)}</p>
      <p>Interest Rate: {loan.interestRate}%</p>
      <p>Tenure: {loan.tenure} months</p>
      <p>Status: {loan.status}</p>

      <h2>EMI Allocation</h2>

      {emiAllocations.length === 0 ? (
        <p>No EMI records available.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>EMI ID</th>
              <th>Payment Amount</th>
              <th>Penalty</th>
              <th>Interest</th>
              <th>Principal</th>
              <th>Bank (80%)</th>
              <th>NBFC (20%)</th>
              <th>Unallocated</th>
            </tr>
          </thead>

          <tbody>
            {emiAllocations.map(({ emiId, paymentAmount, allocation }) => (
              <tr key={emiId}>
                <td>{emiId}</td>
                <td>{formatCurrency(paymentAmount)}</td>
                <td>{formatCurrency(allocation.penalty.total)}</td>
                <td>{formatCurrency(allocation.interest.total)}</td>
                <td>{formatCurrency(allocation.principal.total)}</td>
                <td>
                  {formatCurrency(
                    allocation.penalty.bank + allocation.interest.bank + allocation.principal.bank,
                  )}
                </td>
                <td>
                  {formatCurrency(
                    allocation.penalty.nbfc + allocation.interest.nbfc + allocation.principal.nbfc,
                  )}
                </td>
                <td>{formatCurrency(allocation.unallocatedAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default LoanDetails;
