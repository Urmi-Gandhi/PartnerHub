import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LoanTable from '../components/LoanTable';
import LoanFilters from '../components/LoanFilters';
import type { LoanStatusFilter } from '../components/LoanFilters';
import Pagination from '../components/Pagination';
import { useLoansQuery } from '../hooks/useLoansQuery';
import { useDebounce } from '../hooks/useDebounce';

export default function LoansPage() {
  const navigate = useNavigate();

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<LoanStatusFilter>('All');

  const debouncedSearch = useDebounce(search, 400);

  const { data, isPending, isError, error, isFetching, isPlaceholderData, refetch } = useLoansQuery(
    {
      page,
      limit,
      search: debouncedSearch.trim() || undefined,
      status: status === 'All' ? undefined : status,
    },
  );

  const isSearchPending = search !== debouncedSearch;

  /** Updates search and resets pagination. */
  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  /** Updates status and resets pagination. */
  const handleStatusChange = (value: LoanStatusFilter) => {
    setStatus(value);
    setPage(1);
  };

  /** Updates the page size and returns to page one. */
  const handleLimitChange = (value: number) => {
    setLimit(value);
    setPage(1);
  };

  /** Restores the default filter values. */
  const handleResetFilters = () => {
    setSearch('');
    setStatus('All');
    setPage(1);
  };

  return (
    <div>
      <div className="loans-page-header">
        <div>
          <h2>Loans</h2>
          <p>Total loans: {data?.pagination.total ?? '—'}</p>
        </div>

        <button onClick={() => void refetch()} disabled={isFetching || isSearchPending}>
          {isFetching ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <LoanFilters
        search={search}
        status={status}
        onSearchChange={handleSearchChange}
        onStatusChange={handleStatusChange}
        onReset={handleResetFilters}
      />

      {isPending && <p>Loading loans...</p>}

      {isError && (
        <div role="alert" className="loan-query-error">
          <p>{error.message}</p>

          <button onClick={() => void refetch()}>Retry</button>
        </div>
      )}

      {(isFetching || isSearchPending) && !isPending && (
        <p className="loans-fetching" role="status">
          Updating loans...
        </p>
      )}

      {data && (
        <div
          className={
            isPlaceholderData || isSearchPending
              ? 'loans-results loans-results-loading'
              : 'loans-results'
          }
          aria-busy={isFetching || isSearchPending}
        >
          {data.data.length === 0 ? (
            <p className="loans-empty">No loans found.</p>
          ) : (
            <LoanTable loans={data.data} onSelectLoan={(loan) => navigate(`/loans/${loan.id}`)} />
          )}

          <Pagination
            pagination={data.pagination}
            onPageChange={setPage}
            onLimitChange={handleLimitChange}
            disabled={isPlaceholderData || isSearchPending}
          />
        </div>
      )}
    </div>
  );
}
