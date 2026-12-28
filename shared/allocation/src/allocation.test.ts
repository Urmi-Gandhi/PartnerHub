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

  describe('Allocation waterfall edge cases', () => {
    const outstanding = {
      outstandingPenalty: 2000,
      outstandingInterest: 3000,
      outstandingPrincipal: 10000,
    };

    it('should allocate partial payment only towards penalty', () => {
      const result = allocatePayment({
        ...outstanding,
        paymentAmount: 1000,
      });

      assert.deepEqual(result.penalty, {
        bank: 800,
        nbfc: 200,
        total: 1000,
      });

      assert.equal(result.interest.total, 0);
      assert.equal(result.principal.total, 0);
      assert.equal(result.totalAllocated, 1000);
      assert.equal(result.unallocatedAmount, 0);
    });

    it('should clear penalty before allocating partial interest', () => {
      const result = allocatePayment({
        ...outstanding,
        paymentAmount: 3500,
      });

      assert.deepEqual(result.penalty, {
        bank: 1600,
        nbfc: 400,
        total: 2000,
      });

      assert.deepEqual(result.interest, {
        bank: 1200,
        nbfc: 300,
        total: 1500,
      });

      assert.equal(result.principal.total, 0);
      assert.equal(result.totalAllocated, 3500);
      assert.equal(result.unallocatedAmount, 0);
    });

    it('should split all three allocated components correctly', () => {
      const result = allocatePayment({
        ...outstanding,
        paymentAmount: 10000,
      });

      assert.deepEqual(result.penalty, {
        bank: 1600,
        nbfc: 400,
        total: 2000,
      });

      assert.deepEqual(result.interest, {
        bank: 2400,
        nbfc: 600,
        total: 3000,
      });

      assert.deepEqual(result.principal, {
        bank: 4000,
        nbfc: 1000,
        total: 5000,
      });
    });

    it('should allocate exact outstanding dues without excess', () => {
      const result = allocatePayment({
        ...outstanding,
        paymentAmount: 15000,
      });

      assert.equal(result.penalty.total, 2000);
      assert.equal(result.interest.total, 3000);
      assert.equal(result.principal.total, 10000);
      assert.equal(result.totalAllocated, 15000);
      assert.equal(result.unallocatedAmount, 0);
    });

    it('should return zero allocations for zero payment', () => {
      const result = allocatePayment({
        ...outstanding,
        paymentAmount: 0,
      });

      const zeroAllocation = {
        bank: 0,
        nbfc: 0,
        total: 0,
      };

      assert.deepEqual(result.penalty, zeroAllocation);
      assert.deepEqual(result.interest, zeroAllocation);
      assert.deepEqual(result.principal, zeroAllocation);
      assert.equal(result.totalAllocated, 0);
      assert.equal(result.unallocatedAmount, 0);
    });

    it('should return the entire payment when no dues exist', () => {
      const result = allocatePayment({
        paymentAmount: 5000,
        outstandingPenalty: 0,
        outstandingInterest: 0,
        outstandingPrincipal: 0,
      });

      assert.equal(result.totalAllocated, 0);
      assert.equal(result.unallocatedAmount, 5000);
    });

    it('should preserve every paise across multiple components', () => {
      const result = allocatePayment({
        paymentAmount: 306,
        outstandingPenalty: 101,
        outstandingInterest: 102,
        outstandingPrincipal: 103,
      });

      assert.deepEqual(result.penalty, {
        bank: 80,
        nbfc: 21,
        total: 101,
      });

      assert.deepEqual(result.interest, {
        bank: 81,
        nbfc: 21,
        total: 102,
      });

      assert.deepEqual(result.principal, {
        bank: 82,
        nbfc: 21,
        total: 103,
      });

      assert.equal(result.totalAllocated, 306);
      assert.equal(result.unallocatedAmount, 0);
    });

    it('should allocate one paise without losing money', () => {
      assert.deepEqual(splitBetweenLenders(1), {
        bank: 0,
        nbfc: 1,
        total: 1,
      });
    });

    const invalidAmounts = [-1, 10.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1];

    const amountFields = [
      'paymentAmount',
      'outstandingPenalty',
      'outstandingInterest',
      'outstandingPrincipal',
    ] as const;

    for (const field of amountFields) {
      for (const amount of invalidAmounts) {
        it(`should reject invalid ${field}: ${amount}`, () => {
          assert.throws(
            () =>
              allocatePayment({
                ...outstanding,
                paymentAmount: 10000,
                [field]: amount,
              }),
            /Amounts must be non-negative integers/,
          );
        });
      }
    }

    it('should preserve allocation invariants across payment amounts', () => {
      const paymentAmounts = [0, 1, 100, 1999, 2000, 2001, 4999, 5000, 5001, 14999, 15000, 20000];

      for (const paymentAmount of paymentAmounts) {
        const result = allocatePayment({
          ...outstanding,
          paymentAmount,
        });

        const components = [result.penalty, result.interest, result.principal];

        for (const component of components) {
          assert.equal(component.bank + component.nbfc, component.total);

          assert.ok(component.bank >= 0);
          assert.ok(component.nbfc >= 0);
        }

        assert.equal(
          result.totalAllocated,
          result.penalty.total + result.interest.total + result.principal.total,
        );

        assert.equal(result.totalAllocated + result.unallocatedAmount, paymentAmount);

        assert.ok(result.penalty.total <= outstanding.outstandingPenalty);
        assert.ok(result.interest.total <= outstanding.outstandingInterest);
        assert.ok(result.principal.total <= outstanding.outstandingPrincipal);
      }
    });
  });
});
