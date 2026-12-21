import { useNavigate, useParams } from 'react-router-dom';
import LoanDetails from '../components/LoanDetails';
import { useLoanDetailsQuery } from '../hooks/useLoanDetailsQuery';
import RepaymentDetails from '../components/repayment/RepaymentDetails';

export default function LoanDetailsPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const { loanQuery, lenderSplitQuery } = useLoanDetailsQuery(id ?? '');

  if (!id) {
    return <p>Invalid loan ID.</p>;
  }

  return (
    <div>
      <button type="button" className="loan-back-button" onClick={() => navigate('/loans')}>
        ← Back to Loans
      </button>

      {(loanQuery.isPending || lenderSplitQuery.isPending) && <p>Loading loan details...</p>}

      {loanQuery.isError && (
        <div role="alert" className="loan-query-error">
          <p>{loanQuery.error.message}</p>

          <button onClick={() => void loanQuery.refetch()}>Retry</button>
        </div>
      )}

      {lenderSplitQuery.isError && (
        <div role="alert" className="loan-query-error">
          <p>{lenderSplitQuery.error.message}</p>

          <button onClick={() => void lenderSplitQuery.refetch()}>Retry</button>
        </div>
      )}

      {loanQuery.data && lenderSplitQuery.data && (
        <>
          <LoanDetails loan={loanQuery.data} lenderSplit={lenderSplitQuery.data} />

          <RepaymentDetails
            loanId={loanQuery.data.id}
            onRefreshLoan={async () => {
              await loanQuery.refetch();
            }}
          />
        </>
      )}
    </div>
  );
}
