import type { LenderType } from '../../loan/entities/lender-share.entity.js';
import type { AllocationComponent } from '../../repayment/entities/allocation.entity.js';

export interface SettlementAllocationTotal {
  lenderType: LenderType;
  component: AllocationComponent;
  total: string;
}

export interface SettlementTotals {
  lenderType: LenderType;
  principalAmount: number;
  interestAmount: number;
}

export interface SettlementJobData {
  settlementDate: string;
}

export interface SettlementJobResult {
  settlementDate: string;
  settlementCount: number;
}
