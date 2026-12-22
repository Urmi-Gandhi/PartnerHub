import { createHash } from 'node:crypto';
import type { CreateLoanInput } from '../../loan/interfaces/loan.interface.js';

/** Generates a deterministic SHA-256 hash of the loan request. */
export function createLoanRequestHash(input: CreateLoanInput): string {
  const payload = {
    partnerId: input.partnerId,
    partnerLoanRef: input.partnerLoanRef,
    borrowerName: input.borrowerName,
    borrowerPan: input.borrowerPan,
    amount: input.amount,
    interestRate: input.interestRate,
    tenure: input.tenure,
  };

  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
