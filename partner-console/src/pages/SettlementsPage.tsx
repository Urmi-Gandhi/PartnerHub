import { useEffect, useState } from 'react';
import { apiRequest, ApiError } from '../services/api.service';

interface SettlementsResponse {
  message: string;
  settlements: unknown[];
}

export default function SettlementsPage() {
  const [data, setData] = useState<SettlementsResponse | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  /** Retrieves settlement data from the protected finance API. */
  useEffect(() => {
    let cancelled = false;

    async function loadSettlements() {
      try {
        const response = await apiRequest<SettlementsResponse>('/finance/settlements');

        if (!cancelled) {
          setData(response);
        }
      } catch (error) {
        if (!cancelled) {
          setError(error instanceof ApiError ? error.message : 'Unable to load settlements.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadSettlements();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div>
      <h2>Settlements</h2>

      {isLoading && <p>Loading settlements...</p>}

      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}

      {data && (
        <>
          <p>{data.message}</p>

          {data.settlements.length === 0 && <p>No settlements available yet.</p>}
        </>
      )}
    </div>
  );
}
