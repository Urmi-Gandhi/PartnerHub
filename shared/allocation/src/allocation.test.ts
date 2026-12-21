import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { allocatePayment, splitBetweenLenders } from './allocation.js';

describe('allocatePayment', () => {
  it('should allocate payment in penalty → interest → principal order', () => {
    const result = allocatePayment({
      paymentAmount: 10000,
      outstandingPenalty: 2000,
      outstandingInterest: 3000,
      outstandingPrincipal: 10000,
    });

    assert.equal(result.penalty.total, 2000);
    assert.equal(result.interest.total, 3000);
    assert.equal(result.principal.total, 5000);
    assert.equal(result.totalAllocated, 10000);
    assert.equal(result.unallocatedAmount, 0);
  });

  it('should split allocated amounts between Bank and NBFC', () => {
    const result = allocatePayment({
      paymentAmount: 10000,
      outstandingPenalty: 0,
      outstandingInterest: 0,
      outstandingPrincipal: 10000,
    });

    assert.equal(result.principal.bank, 8000);
    assert.equal(result.principal.nbfc, 2000);
    assert.equal(result.principal.total, 10000);
  });

  it('should handle paise rounding correctly', () => {
    const result = allocatePayment({
      paymentAmount: 101,
      outstandingPenalty: 0,
      outstandingInterest: 0,
      outstandingPrincipal: 101,
    });

    assert.equal(result.principal.bank, 80);
    assert.equal(result.principal.nbfc, 21);
    assert.equal(result.principal.bank + result.principal.nbfc, 101);
  });

  it('should return excess payment as unallocated', () => {
    const result = allocatePayment({
      paymentAmount: 15000,
      outstandingPenalty: 2000,
      outstandingInterest: 3000,
      outstandingPrincipal: 5000,
    });

    assert.equal(result.totalAllocated, 10000);
    assert.equal(result.unallocatedAmount, 5000);
  });

  it('should reject negative payment amounts', () => {
    assert.throws(() =>
      allocatePayment({
        paymentAmount: -100,
        outstandingPenalty: 0,
        outstandingInterest: 0,
        outstandingPrincipal: 1000,
      }),
    );
  });

  it('should accurately allocate maximum safe integer amount', () => {
    const result = allocatePayment({
      paymentAmount: Number.MAX_SAFE_INTEGER,
      outstandingPenalty: 0,
      outstandingInterest: 0,
      outstandingPrincipal: Number.MAX_SAFE_INTEGER,
    });

    assert.equal(result.principal.bank, 7205759403792792);
    assert.equal(result.principal.nbfc, 1801439850948199);
    assert.equal(result.totalAllocated, Number.MAX_SAFE_INTEGER);
    assert.equal(result.unallocatedAmount, 0);
  });
});

describe('splitBetweenLenders', () => {
  it('should split the loan amount between Bank and NBFC', () => {
    assert.deepEqual(splitBetweenLenders(50000000), {
      total: 50000000,
      bank: 40000000,
      nbfc: 10000000,
    });
  });

  it('should handle paise rounding correctly', () => {
    assert.deepEqual(splitBetweenLenders(101), {
      total: 101,
      bank: 80,
      nbfc: 21,
    });
  });

  it('should reject negative amounts', () => {
    assert.throws(() => splitBetweenLenders(-100));
  });

  it('should reject fractional paise', () => {
    assert.throws(() => splitBetweenLenders(100.5));
  });

  it('should accurately split maximum safe integer amount', () => {
    assert.deepEqual(splitBetweenLenders(Number.MAX_SAFE_INTEGER), {
      total: Number.MAX_SAFE_INTEGER,
      bank: 7205759403792792,
      nbfc: 1801439850948199,
    });
  });
});
