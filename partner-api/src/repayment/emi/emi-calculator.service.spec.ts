import { describe, it, expect, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { EmiCalculatorService } from './emi-calculator.service.js';

describe('EmiCalculatorService', () => {
  let service: EmiCalculatorService;

  const input = {
    principal: 12000000,
    annualInterestRate: 12,
    tenure: 12,
    disbursedAt: new Date('2027-01-15T10:00:00Z'),
  };

  beforeEach(() => {
    service = new EmiCalculatorService();
  });

  it('should generate the correct number of installments', () => {
    const schedule = service.generateSchedule(input);

    expect(schedule).toHaveLength(12);
  });

  it('should calculate the first installment correctly', () => {
    const schedule = service.generateSchedule(input);

    expect(schedule[0]).toEqual({
      installmentNumber: 1,
      dueDate: '2027-02-15',
      principalDue: 946185,
      interestDue: 120000,
      penaltyDue: 0,
      totalDue: 1066185,
    });
  });

  it('should allocate the entire loan principal', () => {
    const schedule = service.generateSchedule(input);

    const totalPrincipal = schedule.reduce(
      (total, emi) => total + emi.principalDue,
      0,
    );

    expect(totalPrincipal).toBe(input.principal);
  });

  it('should reduce interest over successive installments', () => {
    const schedule = service.generateSchedule(input);

    expect(schedule[0].interestDue).toBeGreaterThan(schedule[1].interestDue);
  });

  it('should handle zero-interest loans', () => {
    const schedule = service.generateSchedule({
      ...input,
      principal: 100000,
      annualInterestRate: 0,
      tenure: 3,
    });

    expect(schedule.map((emi) => emi.principalDue)).toEqual([
      33333, 33333, 33334,
    ]);

    expect(schedule.every((emi) => emi.interestDue === 0)).toBe(true);
  });

  it('should handle month-end due dates', () => {
    const schedule = service.generateSchedule({
      ...input,
      tenure: 3,
      disbursedAt: new Date('2027-01-31T10:00:00Z'),
    });

    expect(schedule.map((emi) => emi.dueDate)).toEqual([
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
  });

  it('should handle leap-year February', () => {
    const schedule = service.generateSchedule({
      ...input,
      tenure: 2,
      disbursedAt: new Date('2028-01-31T10:00:00Z'),
    });

    expect(schedule[0].dueDate).toBe('2028-02-29');
  });

  it('should generate a single installment', () => {
    const schedule = service.generateSchedule({
      ...input,
      tenure: 1,
    });

    expect(schedule).toHaveLength(1);
    expect(schedule[0].principalDue).toBe(input.principal);
    expect(schedule[0].interestDue).toBe(120000);
  });

  it('should initialize penalties to zero', () => {
    const schedule = service.generateSchedule(input);

    expect(schedule.every((emi) => emi.penaltyDue === 0)).toBe(true);
  });

  it.each([
    { principal: 0 },
    { principal: -100 },
    { principal: 100.5 },
    { annualInterestRate: -1 },
    { annualInterestRate: Infinity },
    { tenure: 0 },
    { tenure: 2.5 },
    { tenure: 601 },
    { disbursedAt: new Date('invalid') },
  ])('should reject invalid input: %j', (invalidInput) => {
    expect(() =>
      service.generateSchedule({
        ...input,
        ...invalidInput,
      }),
    ).toThrow(BadRequestException);
  });
});
