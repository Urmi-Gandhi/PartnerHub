import { describe, expect, it } from 'vitest';
import { createLoanRequestHash } from './idempotency.util.js';
import type { CreateLoanInput } from '../../loan/interfaces/loan.interface.js';

describe('createLoanRequestHash', () => {
  const input: CreateLoanInput = {
    partnerId: 'partner-1',
    partnerLoanRef: 'LOAN-001',
    borrowerName: 'Rahul Sharma',
    borrowerPan: 'ABCDE1234F',
    amount: 500000,
    interestRate: 12,
    tenure: 12,
  };

  it('should generate a SHA-256 hash', () => {
    expect(createLoanRequestHash(input)).toMatch(/^[a-f0-9]{64}$/);
  });

  it('should generate the same hash for identical requests', () => {
    expect(createLoanRequestHash(input)).toBe(
      createLoanRequestHash({ ...input }),
    );
  });

  it('should generate a different hash when amount changes', () => {
    expect(createLoanRequestHash(input)).not.toBe(
      createLoanRequestHash({
        ...input,
        amount: 600000,
      }),
    );
  });

  it('should generate a different hash when partner changes', () => {
    expect(createLoanRequestHash(input)).not.toBe(
      createLoanRequestHash({
        ...input,
        partnerId: 'partner-2',
      }),
    );
  });

  it('should generate a different hash when loan reference changes', () => {
    expect(createLoanRequestHash(input)).not.toBe(
      createLoanRequestHash({
        ...input,
        partnerLoanRef: 'LOAN-002',
      }),
    );
  });

  it('should generate the same hash regardless of property order', () => {
    const reorderedInput: CreateLoanInput = {
      tenure: input.tenure,
      amount: input.amount,
      interestRate: input.interestRate,
      borrowerPan: input.borrowerPan,
      borrowerName: input.borrowerName,
      partnerLoanRef: input.partnerLoanRef,
      partnerId: input.partnerId,
    };

    expect(createLoanRequestHash(input)).toBe(
      createLoanRequestHash(reorderedInput),
    );
  });
});
