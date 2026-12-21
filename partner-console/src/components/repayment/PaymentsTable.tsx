import type { PaymentResponse } from '../../types/repayment.types';

import { formatCurrency } from '../../utils/currency';

interface PaymentsTableProps {
  payments: PaymentResponse[];
}

/** Displays successful and failed payment attempts. */
export default function PaymentsTable({ payments }: PaymentsTableProps) {
  if (payments.length === 0) {
    return <p>No payments available.</p>;
  }

  return (
    <div className="repayment-table-wrapper">
      <table className="repayment-table">
        <thead>
          <tr>
            <th>EMI No.</th>
            <th>Transaction Reference</th>
            <th>Method</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Paid At</th>
            <th>Failure Reason</th>
          </tr>
        </thead>

        <tbody>
          {payments.map((payment) => (
            <tr key={payment.id}>
              <td>{payment.installmentNumber ?? '-'}</td>
              <td>{payment.transactionReference ?? '-'}</td>
              <td>{payment.paymentMethod}</td>
              <td>{formatCurrency(payment.amount)}</td>
              <td>
                <span className={`repayment-status ${payment.status.toLowerCase()}`}>
                  {payment.status}
                </span>
              </td>
              <td>{payment.paidAt ? new Date(payment.paidAt).toLocaleString('en-IN') : '-'}</td>
              <td>{payment.failureReason ?? '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
