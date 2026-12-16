import type { GetLoansQuery } from '../types/loan.types';

export type LoanStatusFilter = 'All' | NonNullable<GetLoansQuery['status']>;

interface LoanFiltersProps {
  search: string;
  status: LoanStatusFilter;
  onSearchChange: (search: string) => void;
  onStatusChange: (status: LoanStatusFilter) => void;
  onReset: () => void;
}

export default function LoanFilters({
  search,
  status,
  onSearchChange,
  onStatusChange,
  onReset,
}: LoanFiltersProps) {
  return (
    <div className="loan-filters">
      <div className="loan-filter-field">
        <label htmlFor="loan-search">Search</label>

        <input
          id="loan-search"
          type="search"
          value={search}
          maxLength={100}
          placeholder="Borrower name or loan reference"
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </div>

      <div className="loan-filter-field">
        <label htmlFor="loan-status">Status</label>

        <select
          id="loan-status"
          value={status}
          onChange={(event) => onStatusChange(event.target.value as LoanStatusFilter)}
        >
          <option value="All">All statuses</option>
          <option value="Pending">Pending</option>
          <option value="Disbursed">Disbursed</option>
          <option value="Completed">Completed</option>
          <option value="Failed">Failed</option>
        </select>
      </div>

      <button type="button" className="loan-filter-reset" onClick={onReset}>
        Reset filters
      </button>
    </div>
  );
}
