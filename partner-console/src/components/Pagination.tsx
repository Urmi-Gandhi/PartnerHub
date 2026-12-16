import type { Pagination as PaginationData } from '../types/pagination.types';

interface PaginationProps {
  pagination: PaginationData;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  disabled?: boolean;
}

export default function Pagination({
  pagination,
  onPageChange,
  onLimitChange,
  disabled = false,
}: PaginationProps) {
  const { page, limit, total, totalPages } = pagination;

  const start = total === 0 || page > totalPages ? 0 : (page - 1) * limit + 1;

  const end = start === 0 ? 0 : Math.min(page * limit, total);

  return (
    <div className="pagination">
      <div className="pagination-limit">
        <label htmlFor="page-limit">Rows per page:</label>

        <select
          id="page-limit"
          value={limit}
          disabled={disabled}
          onChange={(event) => onLimitChange(Number(event.target.value))}
        >
          <option value={5}>5</option>
          <option value={10}>10</option>
          <option value={20}>20</option>
          <option value={50}>50</option>
        </select>
      </div>

      <span>
        Showing {start}–{end} of {total} loans
      </span>

      <div className="pagination-controls">
        <button
          type="button"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </button>

        <span>
          Page {totalPages === 0 ? 0 : page} of {totalPages}
        </span>

        <button
          type="button"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
