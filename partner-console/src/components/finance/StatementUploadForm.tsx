import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { useUploadStatementMutation } from '../../hooks/useFinanceMutations';

interface StatementUploadFormProps {
  onBatchCreated: (batchId: string) => void;
  disabled?: boolean;
}

const MAX_FILE_SIZE = 20 * 1024 * 1024;

/** Uploads a bank statement CSV for reconciliation. */
export default function StatementUploadForm({
  onBatchCreated,
  disabled = false,
}: StatementUploadFormProps) {
  const [file, setFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const mutation = useUploadStatementMutation();

  /** Validates the selected bank statement file. */
  function handleFileChange(selectedFile: File | null) {
    setValidationError('');
    setFile(null);
    mutation.reset();

    if (!selectedFile) {
      return;
    }

    if (!selectedFile.name.toLowerCase().endsWith('.csv')) {
      setValidationError('Only CSV files are allowed.');
      return;
    }

    if (selectedFile.size === 0) {
      setValidationError('The selected file is empty.');
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setValidationError('File size must not exceed 20 MB.');
      return;
    }

    setFile(selectedFile);
  }

  /** Uploads the selected file and opens the new batch. */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!file || disabled || mutation.isPending) {
      return;
    }

    mutation.mutate(file, {
      onSuccess: (response) => {
        setFile(null);

        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }

        onBatchCreated(response.batchId);
      },
    });
  }

  return (
    <section className="finance-card">
      <h3>Upload bank statement</h3>

      <p className="finance-muted">
        Upload a CSV containing UTR and amount columns. Amounts must be in rupees.
      </p>

      <form onSubmit={handleSubmit}>
        <div className="finance-upload-area">
          <label htmlFor="bank-statement">Select bank statement</label>

          <input
            ref={fileInputRef}
            id="bank-statement"
            type="file"
            accept=".csv,text/csv"
            disabled={disabled || mutation.isPending}
            onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
          />

          <span className="finance-muted">CSV only · Maximum 20 MB</span>

          {file && (
            <span>
              Selected: {file.name} ({(file.size / 1024).toFixed(2)} KB)
            </span>
          )}
        </div>

        {validationError && (
          <div className="form-error" role="alert">
            {validationError}
          </div>
        )}

        {mutation.isError && (
          <div className="form-error" role="alert">
            {mutation.error.message}
          </div>
        )}

        {mutation.isSuccess && (
          <div className="form-success" role="status">
            Bank statement queued for reconciliation.
          </div>
        )}

        <button type="submit" disabled={!file || disabled || mutation.isPending}>
          {mutation.isPending ? 'Uploading...' : 'Upload and reconcile'}
        </button>
      </form>
    </section>
  );
}
