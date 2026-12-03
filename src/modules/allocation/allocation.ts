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
    penalty: {
      total: penaltyTotal,
      bank: Math.floor((penaltyTotal * 80) / 100),
      nbfc: penaltyTotal - Math.floor((penaltyTotal * 80) / 100),
    },

    interest: {
      total: interestTotal,
      bank: Math.floor((interestTotal * 80) / 100),
      nbfc: interestTotal - Math.floor((interestTotal * 80) / 100),
    },

    principal: {
      total: principalTotal,
      bank: Math.floor((principalTotal * 80) / 100),
      nbfc: principalTotal - Math.floor((principalTotal * 80) / 100),
    },

    totalAllocated: penaltyTotal + interestTotal + principalTotal,
    unallocatedAmount: remainingPayment,
  };
}
