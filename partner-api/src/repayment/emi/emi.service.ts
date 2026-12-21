import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { Emi, EmiStatus } from '../entities/emi.entity.js';
import { Loan } from '../../loan/entities/loan.entity.js';
import { EmiCalculatorService } from './emi-calculator.service.js';

@Injectable()
export class EmiService {
  constructor(private readonly emiCalculatorService: EmiCalculatorService) {}

  /** Generates and stores a repayment schedule for a disbursed loan. */
  async createSchedule(
    loanId: string,
    disbursedAt: Date,
    manager: EntityManager,
  ): Promise<Emi[]> {
    const loan = await manager.findOne(Loan, {
      where: { id: loanId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!loan) {
      throw new NotFoundException('Loan not found');
    }

    if (loan.status !== 'DISBURSED') {
      throw new ConflictException(
        'Repayment schedule requires a disbursed loan',
      );
    }

    const existingSchedule = await manager.find(Emi, {
      where: { loanId },
      order: { installmentNumber: 'ASC' },
    });

    if (existingSchedule.length > 0) {
      return existingSchedule;
    }

    const schedule = this.emiCalculatorService.generateSchedule({
      principal: loan.amount,
      annualInterestRate: Number(loan.interestRate),
      tenure: loan.tenure,
      disbursedAt,
    });

    if (schedule.some((item) => item.totalDue <= 0)) {
      throw new BadRequestException(
        'Repayment schedule contains zero-value installments',
      );
    }

    const emis = schedule.map((item) =>
      manager.create(Emi, {
        loanId,
        installmentNumber: item.installmentNumber,
        dueDate: item.dueDate,
        principalDue: item.principalDue,
        interestDue: item.interestDue,
        penaltyDue: item.penaltyDue,
        outstandingPrincipal: item.principalDue,
        outstandingInterest: item.interestDue,
        outstandingPenalty: item.penaltyDue,
        status: EmiStatus.PENDING,
      }),
    );

    return manager.save(Emi, emis);
  }
}
