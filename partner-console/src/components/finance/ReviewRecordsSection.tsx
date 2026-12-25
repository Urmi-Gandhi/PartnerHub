import { useState } from 'react';

import { useReviewRecordsQuery } from '../../hooks/useFinanceQueries';

import type {
  ReconciliationRecordResponse,
  ReconciliationReviewStatus,
} from '../../types/finance.types';

import ReviewRecordsTable from './ReviewRecordsTable';
import ReviewPagination from './ReviewPagination';
import ResolveRecordModal from './ResolveRecordModal';

interface ReviewRecordsSectionProps {
  batchId: string;
}

/** Manages review filtering, pagination and manual resolution. */
export default function ReviewRecordsSection({ batchId }: ReviewRecordsSectionProps) {
  const [reviewStatus, setReviewStatus] = useState<ReconciliationReviewStatus>('Pending');

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [selectedRecord, setSelectedRecord] = useState<ReconciliationRecordResponse | null>(null);

  const reviewQuery = useReviewRecordsQuery(batchId, {
    page,
    limit,
    reviewStatus,
  });

  const pendingQuery = useReviewRecordsQuery(batchId, {
    page: 1,
    limit: 1,
    reviewStatus: 'Pending',
  });

  const resolvedQuery = useReviewRecordsQuery(batchId, {
    page: 1,
    limit: 1,
    reviewStatus: 'Resolved',
  });

  const data = reviewQuery.data;

  /** Changes the review filter and resets pagination. */
  function handleStatusChange(status: ReconciliationReviewStatus) {
    setReviewStatus(status);
    setPage(1);
  }

  /** Changes page size and resets the current page. */
  function handleLimitChange(value: number) {
    setLimit(value);
    setPage(1);
  }

  /** Refreshes review records and both status counts. */
  function handleRefresh() {
    void Promise.all([reviewQuery.refetch(), pendingQuery.refetch(), resolvedQuery.refetch()]);
  }

  const isFetching = reviewQuery.isFetching || pendingQuery.isFetching || resolvedQuery.isFetching;

  return (
    <section className="finance-card">
      <div className="finance-section-heading">
        <div>
          <h3>Review records</h3>

          <p className="finance-muted">
            Review and resolve unmatched or invalid bank statement entries.
          </p>
        </div>

        <button type="button" disabled={isFetching} onClick={handleRefresh}>
          {isFetching ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div
        className="finance-tabs finance-review-tabs"
        role="group"
        aria-label="Review status filter"
      >
        <button
          type="button"
          aria-pressed={reviewStatus === 'Pending'}
          className={reviewStatus === 'Pending' ? 'active' : ''}
          onClick={() => handleStatusChange('Pending')}
        >
          Pending ({pendingQuery.data?.total ?? '—'})
        </button>

        <button
          type="button"
          aria-pressed={reviewStatus === 'Resolved'}
          className={reviewStatus === 'Resolved' ? 'active' : ''}
          onClick={() => handleStatusChange('Resolved')}
        >
          Resolved ({resolvedQuery.data?.total ?? '—'})
        </button>
      </div>

      {reviewQuery.isPending && <p role="status">Loading review records...</p>}

      {reviewQuery.isError && (
        <div className="form-error" role="alert">
          {reviewQuery.error.message}
        </div>
      )}

      {data && (
        <>
          {data.records.length === 0 ? (
            <div className="finance-empty">
              <p>No {reviewStatus.toLowerCase()} records on this page.</p>

              {page > 1 && (
                <button type="button" onClick={() => setPage(1)}>
                  Return to first page
                </button>
              )}
            </div>
          ) : (
            <ReviewRecordsTable records={data.records} onResolve={setSelectedRecord} />
          )}

          {(data.total > 0 || page > 1) && (
            <ReviewPagination
              page={page}
              limit={limit}
              total={data.total}
              totalPages={data.totalPages}
              disabled={reviewQuery.isFetching}
              onPageChange={setPage}
              onLimitChange={handleLimitChange}
            />
          )}
        </>
      )}

      {selectedRecord && (
        <ResolveRecordModal
          key={selectedRecord.id}
          record={selectedRecord}
          onClose={() => {
            setSelectedRecord(null);
            setPage(1);
          }}
        />
      )}
    </section>
  );
}
