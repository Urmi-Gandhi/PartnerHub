import {
  Injectable,
  InternalServerErrorException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import type {
  Loan,
  CreateLoanInput,
  LenderSplit,
} from './interfaces/loan.interface.js';
import { AllocationService } from '../repayment/allocation/allocation.service.js';
import { Loan as LoanEntity } from './entities/loan.entity.js';
import { LenderShare, LenderType } from './entities/lender-share.entity.js';
import { DataSource, Repository } from 'typeorm';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Partner } from '../partner/entities/partner.entity.js';
import { createLoanSchema } from './validation/create-loan.validation.js';

@Injectable()
export class LoanService {
  /** Converts a loan entity into the API response format. */
  private toLoanResponse(loan: LoanEntity): Loan {
    return {
      id: loan.id,
      partnerId: loan.partnerId,
      partnerLoanRef: loan.partnerLoanRef,
      borrowerName: loan.borrowerName,
      amount: loan.amount,
      interestRate: loan.interestRate,
      tenure: loan.tenure,
      status: loan.status,
      createdAt: loan.createdAt.toISOString(),
    };
  }
  constructor(
    private readonly allocationService: AllocationService,

    @InjectRepository(LoanEntity)
    private readonly loanRepository: Repository<LoanEntity>,

    @InjectRepository(LenderShare)
    private readonly lenderShareRepository: Repository<LenderShare>,

    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  /** Books a loan and its lender contributions in a single transaction. */
  async createLoan(input: CreateLoanInput): Promise<Loan> {
    this.validateLoanInput(input);

    return this.dataSource.transaction(async (manager) => {
      const partner = await manager.findOne(Partner, {
        where: { id: input.partnerId },
      });

      if (!partner) {
        throw new NotFoundException(`Partner ${input.partnerId} not found`);
      }

      if (!partner.isActive) {
        throw new BadRequestException('Partner is inactive');
      }

      const split = this.allocationService.split(input.amount);

      const loan = manager.create(LoanEntity, {
        ...input,
        status: 'Pending',
      });

      const savedLoan = await manager.save(LoanEntity, loan);

      const bankShare = manager.create(LenderShare, {
        loanId: savedLoan.id,
        lenderType: LenderType.BANK,
        percentage: 80,
        amount: split.bank,
      });

      const nbfcShare = manager.create(LenderShare, {
        loanId: savedLoan.id,
        lenderType: LenderType.NBFC,
        percentage: 20,
        amount: split.nbfc,
      });

      await manager.save(LenderShare, [bankShare, nbfcShare]);

      return this.toLoanResponse(savedLoan);
    });
  }

  /** Validates loan booking input before database operations. */
  private validateLoanInput(input: CreateLoanInput): void {
    const { error } = createLoanSchema.validate(input);

    if (error) {
      throw new BadRequestException(
        error.details.map((detail) => detail.message),
      );
    }
  }

  /** Retrieves a loan from PostgreSQL by its unique ID. */
  async getLoanById(id: string): Promise<Loan | undefined> {
    const loan = await this.loanRepository.findOne({
      where: { id },
    });

    return loan ? this.toLoanResponse(loan) : undefined;
  }

  /** Retrieves all loans belonging to a partner, newest first. */
  async getLoansByPartnerId(partnerId: string): Promise<Loan[]> {
    const loans = await this.loanRepository.find({
      where: { partnerId },
      order: {
        createdAt: 'DESC',
      },
    });

    return loans.map((loan) => this.toLoanResponse(loan));
  }

  /** Retrieves the stored lender contributions for a loan. */
  async getLenderSplit(id: string): Promise<LenderSplit | undefined> {
    const loan = await this.getLoanById(id);

    if (!loan) {
      return undefined;
    }

    const lenderShares = await this.lenderShareRepository.find({
      where: { loanId: id },
    });

    const bank = lenderShares.find(
      (share) => share.lenderType === LenderType.BANK,
    );

    const nbfc = lenderShares.find(
      (share) => share.lenderType === LenderType.NBFC,
    );

    if (!bank || !nbfc) {
      throw new InternalServerErrorException(
        `Lender shares are missing for loan ${id}`,
      );
    }

    return {
      loanId: loan.id,
      totalAmount: loan.amount,
      bank: {
        percentage: bank.percentage,
        amount: bank.amount,
      },
      nbfc: {
        percentage: nbfc.percentage,
        amount: nbfc.amount,
      },
    };
  }
}
