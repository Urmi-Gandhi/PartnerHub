interface ReviewPaginationProps {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  disabled?: boolean;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
}

/** Provides server-side pagination for review records. */
export default function ReviewPagination({
  page,
  limit,
  total,
  totalPages,
  disabled = false,
  onPageChange,
  onLimitChange,
}: ReviewPaginationProps) {
  const firstRecord = total === 0 ? 0 : (page - 1) * limit + 1;

  const lastRecord = Math.min(page * limit, total);

  return (
    <div className="pagination">
      <span>
        Showing {firstRecord}–{lastRecord} of {total}
      </span>

      <div className="pagination-limit">
        <label htmlFor="review-page-limit">Rows per page</label>

        <select
          id="review-page-limit"
          value={limit}
          disabled={disabled}
          onChange={(event) => onLimitChange(Number(event.target.value))}
        >
          <option value={10}>10</option>
          <option value={25}>25</option>
          <option value={50}>50</option>
          <option value={100}>100</option>
        </select>
      </div>

      <div className="pagination-controls">
        <button
          type="button"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </button>

        <span>
          Page {page} of {Math.max(totalPages, 1)}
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
