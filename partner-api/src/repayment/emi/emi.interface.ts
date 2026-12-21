export interface EmiScheduleInput {
  principal: number;
  annualInterestRate: number;
  tenure: number;
  disbursedAt: Date;
}

export interface EmiScheduleItem {
  installmentNumber: number;
  dueDate: string;
  principalDue: number;
  interestDue: number;
  penaltyDue: number;
  totalDue: number;
}
