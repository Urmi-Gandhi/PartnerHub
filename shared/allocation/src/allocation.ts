export interface AllocationInput {
  paymentAmount: number;
  outstandingPenalty: number;
  outstandingInterest: number;
  outstandingPrincipal: number;
}

export interface ComponentAllocation {
  bank: number;
  nbfc: number;
  total: number;
}

export interface AllocationResult {
  penalty: ComponentAllocation;
  interest: ComponentAllocation;
  principal: ComponentAllocation;
  totalAllocated: number;
  unallocatedAmount: number;
}

/** Validates all monetary inputs in paise. */
function validateAmounts(input: AllocationInput): void {
  if (Object.values(input).some((amount) => !Number.isSafeInteger(amount) || amount < 0)) {
    throw new Error('Amounts must be non-negative integers.');
  }
}

/** Splits an amount in paise between Bank (80%) and NBFC (20%). */
export function splitBetweenLenders(amount: number): ComponentAllocation {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error('Amount must be a non-negative integer.');
  }

  const bank = Number((BigInt(amount) * 4n) / 5n);

  return {
    total: amount,
    bank,
    nbfc: amount - bank,
  };
}

/**
 * Allocates borrower payments using the penalty → interest → principal waterfall.
 * Splits each allocated amount between Bank (80%) and NBFC (20%).
 */
export function allocatePayment(input: AllocationInput): AllocationResult {
  validateAmounts(input);

  let remainingPayment = input.paymentAmount;

  // Allocates the smaller of the remaining payment and outstanding amount.
  const allocateComponent = (outstandingAmount: number): number => {
    const allocatedAmount = Math.min(remainingPayment, outstandingAmount);

    remainingPayment -= allocatedAmount;

    return allocatedAmount;
  };

  // Apply the payment waterfall in order.
  const penaltyTotal = allocateComponent(input.outstandingPenalty);
  const interestTotal = allocateComponent(input.outstandingInterest);
  const principalTotal = allocateComponent(input.outstandingPrincipal);

  // Split each component between Bank and NBFC.
  return {
    penalty: splitBetweenLenders(penaltyTotal),
    interest: splitBetweenLenders(interestTotal),
    principal: splitBetweenLenders(principalTotal),
    totalAllocated: penaltyTotal + interestTotal + principalTotal,
    unallocatedAmount: remainingPayment,
  };
}
