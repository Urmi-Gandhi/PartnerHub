import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError } from '../services/loan.service';
import { useCreateLoanMutation } from '../hooks/useCreateLoanMutation';
import type { FormStatus, LoanResponse } from '../types/loan.types';
import FieldError from './FieldError';

interface AddLoanFormProps {
  onLoanCreated: (loan: LoanResponse) => void;
  onCancel: () => void;
}

const initialForm = {
  partnerLoanRef: '',
  borrowerName: '',
  borrowerPan: '',
  amount: '',
  tenure: '',
  rate: '',
};

type FormField = keyof typeof initialForm;

type FieldErrors = Partial<Record<FormField, string[]>>;

/** Identifies the form field associated with an API error. */
function getErrorField(message: string): FormField | undefined {
  const normalized = message.toLowerCase().replace(/[\s"]/g, '');

  const fields: FormField[] = [
    'partnerLoanRef',
    'borrowerName',
    'borrowerPan',
    'amount',
    'tenure',
    'rate',
  ];

  if (normalized.startsWith('interestrate')) {
    return 'rate';
  }

  return fields.find((field) => normalized.startsWith(field.toLowerCase()));
}

export default function AddLoanForm({ onLoanCreated, onCancel }: AddLoanFormProps) {
  const [form, setForm] = useState(initialForm);
  const [status, setStatus] = useState<FormStatus>('idle');
  const [errors, setErrors] = useState<string[]>([]);
  const [correlationId, setCorrelationId] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const createLoanMutation = useCreateLoanMutation();

  /** Updates a field and clears its previous validation errors. */
  function updateField(field: FormField, value: string) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setFieldErrors((previous) => {
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  /** Submits loan details and handles API responses. */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (status === 'submitting' || status === 'success') return;

    setStatus('submitting');
    setErrors([]);
    setFieldErrors({});
    setCorrelationId('');

    try {
      const loan = await createLoanMutation.mutateAsync({
        partnerId: import.meta.env.VITE_PARTNER_ID,
        partnerLoanRef: form.partnerLoanRef,
        borrowerName: form.borrowerName,
        borrowerPan: form.borrowerPan,
        amount: form.amount.trim() ? Math.round(Number(form.amount) * 100) : 0,
        tenure: form.tenure.trim() ? Number(form.tenure) : 0,
        rate: form.rate.trim() ? Number(form.rate) : -1,
      });

      setStatus('success');
      onLoanCreated(loan);
    } catch (error) {
      setStatus('error');

      if (error instanceof ApiError) {
        const messages = Array.isArray(error.details.message)
          ? error.details.message
          : [error.details.message];

        const nextFieldErrors: FieldErrors = {};
        const generalErrors: string[] = [];

        messages.forEach((message) => {
          const field = getErrorField(message);

          if (field) {
            nextFieldErrors[field] = [...(nextFieldErrors[field] ?? []), message];
          } else {
            generalErrors.push(message);
          }
        });

        setFieldErrors(nextFieldErrors);
        setErrors(generalErrors);
        setCorrelationId(error.details.correlationId);
      } else {
        setErrors(['Unable to submit the loan. Please try again.']);
      }
    }
  }

  const isSubmitting = status === 'submitting';
  const isSuccess = status === 'success';

  return (
    <div className="add-loan-container">
      <h2>Add New Loan</h2>

      <form onSubmit={handleSubmit} noValidate>
        <fieldset disabled={isSubmitting || isSuccess}>
          {/* Partner Loan Reference */}
          <div className="form-group">
            <label htmlFor="partnerLoanRef">Partner Loan Reference</label>

            <input
              id="partnerLoanRef"
              value={form.partnerLoanRef}
              aria-invalid={!!fieldErrors.partnerLoanRef?.length}
              aria-describedby={
                fieldErrors.partnerLoanRef?.length ? 'partnerLoanRef-error' : undefined
              }
              onChange={(event) => updateField('partnerLoanRef', event.target.value)}
            />

            <FieldError id="partnerLoanRef-error" errors={fieldErrors.partnerLoanRef} />
          </div>

          {/* Borrower Name */}
          <div className="form-group">
            <label htmlFor="borrowerName">Borrower Name</label>

            <input
              id="borrowerName"
              value={form.borrowerName}
              aria-invalid={!!fieldErrors.borrowerName?.length}
              aria-describedby={fieldErrors.borrowerName?.length ? 'borrowerName-error' : undefined}
              onChange={(event) => updateField('borrowerName', event.target.value)}
            />

            <FieldError id="borrowerName-error" errors={fieldErrors.borrowerName} />
          </div>

          {/* Borrower PAN */}
          <div className="form-group">
            <label htmlFor="borrowerPan">Borrower PAN</label>

            <input
              id="borrowerPan"
              value={form.borrowerPan}
              aria-invalid={!!fieldErrors.borrowerPan?.length}
              aria-describedby={fieldErrors.borrowerPan?.length ? 'borrowerPan-error' : undefined}
              onChange={(event) => updateField('borrowerPan', event.target.value)}
            />

            <FieldError id="borrowerPan-error" errors={fieldErrors.borrowerPan} />
          </div>

          {/* Loan Amount */}
          <div className="form-group">
            <label htmlFor="amount">Loan Amount (₹)</label>

            <input
              id="amount"
              type="number"
              step="0.01"
              value={form.amount}
              aria-invalid={!!fieldErrors.amount?.length}
              aria-describedby={fieldErrors.amount?.length ? 'amount-error' : undefined}
              onChange={(event) => updateField('amount', event.target.value)}
            />

            <FieldError id="amount-error" errors={fieldErrors.amount} />
          </div>

          {/* Tenure */}
          <div className="form-group">
            <label htmlFor="tenure">Tenure (months)</label>

            <input
              id="tenure"
              type="number"
              value={form.tenure}
              aria-invalid={!!fieldErrors.tenure?.length}
              aria-describedby={fieldErrors.tenure?.length ? 'tenure-error' : undefined}
              onChange={(event) => updateField('tenure', event.target.value)}
            />

            <FieldError id="tenure-error" errors={fieldErrors.tenure} />
          </div>

          {/* Interest Rate */}
          <div className="form-group">
            <label htmlFor="rate">Interest Rate (%)</label>

            <input
              id="rate"
              type="number"
              step="0.01"
              value={form.rate}
              aria-invalid={!!fieldErrors.rate?.length}
              aria-describedby={fieldErrors.rate?.length ? 'rate-error' : undefined}
              onChange={(event) => updateField('rate', event.target.value)}
            />

            <FieldError id="rate-error" errors={fieldErrors.rate} />
          </div>
        </fieldset>

        {/* General API errors */}
        {status === 'error' && (errors.length > 0 || correlationId) && (
          <div className="form-error" role="alert">
            {errors.map((error, index) => (
              <p key={index}>{error}</p>
            ))}

            {correlationId && <small>Correlation ID: {correlationId}</small>}
          </div>
        )}

        {/* Success message */}
        {isSuccess && (
          <div className="form-success" role="status">
            Loan created successfully!
          </div>
        )}

        {/* Form actions */}
        <div className="form-actions">
          <button type="button" onClick={onCancel} disabled={isSubmitting}>
            {isSuccess ? 'Back to Loans' : 'Cancel'}
          </button>

          <button type="submit" disabled={isSubmitting || isSuccess}>
            {isSubmitting ? 'Submitting...' : isSuccess ? 'Loan Created' : 'Submit Loan'}
          </button>
        </div>
      </form>
    </div>
  );
}
