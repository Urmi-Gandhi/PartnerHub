import type { LoanCollectionResponse } from '../../types/repayment.types';

import { formatCurrency } from '../../utils/currency';

interface CollectionsTableProps {
  collections: LoanCollectionResponse[];
}

/** Displays UPI and AutoNEFT collection records. */
export default function CollectionsTable({ collections }: CollectionsTableProps) {
  if (collections.length === 0) {
    return <p>No collections available.</p>;
  }

  return (
    <div className="repayment-table-wrapper">
      <table className="repayment-table">
        <thead>
          <tr>
            <th>EMI No.</th>
            <th>Method</th>
            <th>Reference</th>
            <th>Expected</th>
            <th>Received</th>
            <th>Remaining</th>
            <th>Status</th>
          </tr>
        </thead>

        <tbody>
          {collections.map((collection) => (
            <tr key={collection.id}>
              <td>{collection.installmentNumber}</td>
              <td>{collection.paymentMethod}</td>
              <td>{collection.reference}</td>
              <td>{formatCurrency(collection.expectedAmount)}</td>
              <td>{formatCurrency(collection.receivedAmount)}</td>
              <td>{formatCurrency(collection.expectedAmount - collection.receivedAmount)}</td>
              <td>
                <span className={`repayment-status ${collection.status.toLowerCase()}`}>
                  {collection.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
