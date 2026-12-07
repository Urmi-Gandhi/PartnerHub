import { Injectable } from '@nestjs/common';
import { allocatePayment, splitBetweenLenders } from '@partnerhub/allocation';
import type {
  AllocationInput,
  AllocationResult,
  ComponentAllocation,
} from '@partnerhub/allocation';

@Injectable()
export class AllocationService {
  /** Allocates borrower payments using the shared allocation logic. */
  allocate(input: AllocationInput): AllocationResult {
    return allocatePayment(input);
  }

  /** Calculates the Bank and NBFC contribution for an amount. */
  split(amount: number): ComponentAllocation {
    return splitBetweenLenders(amount);
  }
}
