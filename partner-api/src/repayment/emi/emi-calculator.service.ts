import { Injectable, BadRequestException } from '@nestjs/common';
import type { EmiScheduleInput, EmiScheduleItem } from './emi.interface.js';

@Injectable()
export class EmiCalculatorService {
  /** Ensures that a loan can produce a valid repayment schedule. */
  validateSchedule(input: EmiScheduleInput): void {
    const schedule = this.generateSchedule(input);

    if (schedule.some((item) => item.totalDue <= 0)) {
      throw new BadRequestException(
        'Repayment schedule contains zero-value installments',
      );
    }
  }

  /** Generates a monthly reducing balance repayment schedule. */
  generateSchedule(input: EmiScheduleInput): EmiScheduleItem[] {
    this.validateInput(input);

    const { principal, annualInterestRate, tenure, disbursedAt } = input;

    const monthlyRate = annualInterestRate / 100 / 12;

    const monthlyEmi = this.calculateMonthlyEmi(principal, monthlyRate, tenure);

    let remainingPrincipal = principal;

    const schedule: EmiScheduleItem[] = [];

    for (let month = 1; month <= tenure; month++) {
      const interestDue = Math.round(remainingPrincipal * monthlyRate);

      const principalDue =
        month === tenure
          ? remainingPrincipal
          : Math.min(remainingPrincipal, Math.max(0, monthlyEmi - interestDue));

      remainingPrincipal -= principalDue;

      const totalDue = principalDue + interestDue;

      if (!Number.isSafeInteger(totalDue)) {
        throw new BadRequestException(
          'Installment amount exceeds safe integer range',
        );
      }

      schedule.push({
        installmentNumber: month,
        dueDate: this.calculateDueDate(disbursedAt, month),
        principalDue,
        interestDue,
        penaltyDue: 0,
        totalDue,
      });
    }

    return schedule;
  }

  /** Calculates the monthly EMI amount in paise. */
  private calculateMonthlyEmi(
    principal: number,
    monthlyRate: number,
    tenure: number,
  ): number {
    const emi =
      monthlyRate === 0
        ? principal / tenure
        : (principal * monthlyRate) /
          -Math.expm1(-tenure * Math.log1p(monthlyRate));

    const roundedEmi = Math.round(emi);

    if (!Number.isSafeInteger(roundedEmi)) {
      throw new BadRequestException('EMI amount exceeds safe integer range');
    }

    return roundedEmi;
  }

  /** Calculates monthly due dates with month-end adjustment. */
  private calculateDueDate(disbursedAt: Date, monthOffset: number): string {
    const year = disbursedAt.getUTCFullYear();
    const month = disbursedAt.getUTCMonth();
    const day = disbursedAt.getUTCDate();

    const targetDate = new Date(Date.UTC(year, month + monthOffset, 1));

    const lastDayOfMonth = new Date(
      Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth() + 1, 0),
    ).getUTCDate();

    targetDate.setUTCDate(Math.min(day, lastDayOfMonth));

    return targetDate.toISOString().slice(0, 10);
  }

  /** Validates the repayment schedule input. */
  private validateInput(input: EmiScheduleInput): void {
    const { principal, annualInterestRate, tenure, disbursedAt } = input;

    if (
      !Number.isSafeInteger(principal) ||
      principal <= 0 ||
      !Number.isFinite(annualInterestRate) ||
      annualInterestRate < 0 ||
      annualInterestRate > 999.99 ||
      !Number.isInteger(tenure) ||
      tenure <= 0 ||
      tenure > 600 ||
      !(disbursedAt instanceof Date) ||
      Number.isNaN(disbursedAt.getTime())
    ) {
      throw new BadRequestException('Invalid EMI schedule input');
    }
  }
}
