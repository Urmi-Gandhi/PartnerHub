import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { useResolveRecordMutation } from '../../hooks/useFinanceMutations';

import type { ReconciliationRecordResponse } from '../../types/finance.types';

import { formatCurrency } from '../../utils/currency';

interface ResolveRecordModalProps {
  record: ReconciliationRecordResponse;
  onClose: () => void;
}

/** Allows finance users to resolve a reconciliation exception. */
export default function ResolveRecordModal({ record, onClose }: ResolveRecordModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [resolutionNote, setResolutionNote] = useState('');

  const mutation = useResolveRecordMutation();

  const trimmedNote = resolutionNote.trim();

  const isValid = trimmedNote.length >= 5 && trimmedNote.length <= 1000;

  useEffect(() => {
    const dialog = dialogRef.current;

    dialog?.showModal();

    return () => {
      dialog?.close();
    };
  }, []);

  /** Submits the manual resolution note. */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isValid || mutation.isPending) {
      return;
    }

    mutation.mutate(
      {
        batchId: record.batchId,
        recordId: record.id,
        resolutionNote: trimmedNote,
      },
      {
        onSuccess: () => {
          onClose();
        },
      },
    );
  }

  return (
    <dialog
      ref={dialogRef}
      className="finance-modal"
      aria-labelledby="resolve-modal-title"
      onCancel={(event) => {
        event.preventDefault();

        if (!mutation.isPending) {
          onClose();
        }
      }}
    >
      <h3 id="resolve-modal-title">Resolve reconciliation record</h3>

      <dl className="finance-batch-details">
        <dt>Row number</dt>
        <dd>{record.rowNumber}</dd>

        <dt>UTR</dt>
        <dd>{record.utr ?? '—'}</dd>

        <dt>Amount</dt>
        <dd>{record.amount === null ? '—' : formatCurrency(record.amount)}</dd>

        <dt>Status</dt>
        <dd>{record.status}</dd>

        <dt>Mismatch reason</dt>
        <dd>{record.mismatchReason ?? '—'}</dd>
      </dl>

      <div className="finance-resolution-notice">
        Resolving this record confirms that the exception has been reviewed. It does not modify
        payments, allocations or settlement amounts.
      </div>

      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="resolution-note">Resolution note</label>

          <textarea
            id="resolution-note"
            value={resolutionNote}
            placeholder="Explain how this exception was reviewed..."
            rows={5}
            minLength={5}
            maxLength={1000}
            required
            disabled={mutation.isPending}
            onChange={(event) => setResolutionNote(event.target.value)}
          />

          <span className="finance-muted">
            {resolutionNote.length}/1000 characters. Minimum 5 characters.
          </span>
        </div>

        {mutation.isError && (
          <div className="form-error" role="alert">
            {mutation.error.message}
          </div>
        )}

        <div className="form-actions">
          <button
            type="button"
            className="finance-secondary-button"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Cancel
          </button>

          <button type="submit" disabled={!isValid || mutation.isPending}>
            {mutation.isPending ? 'Resolving...' : 'Confirm resolution'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
