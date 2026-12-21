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
import { DataSource, Repository, Brackets } from 'typeorm';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Partner } from '../partner/entities/partner.entity.js';
import { createLoanSchema } from './validation/create-loan.validation.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuditContext } from '../audit/interfaces/audit-context.interface.js';
import { createLoanAuditSnapshot } from '../audit/utils/audit-snapshot.util.js';
import type { GetLoansQueryDto } from './dto/get-loans-query.dto.js';
import type { PaginatedResponse } from '../common/interfaces/paginated-response.interface.js';
import { DisbursementService } from '../disbursement/disbursement.service.js';
import { EmiCalculatorService } from '../repayment/emi/emi-calculator.service.js';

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

    private readonly auditService: AuditService,

    private readonly disbursementService: DisbursementService,

    private readonly emiCalculatorService: EmiCalculatorService,
  ) {}

  /** Books a loan atomically and initiates bank disbursement. */
  async createLoan(
    input: CreateLoanInput,
    auditContext: AuditContext,
  ): Promise<Loan> {
    this.validateLoanInput(input);

    this.emiCalculatorService.validateSchedule({
      principal: input.amount,
      annualInterestRate: input.interestRate,
      tenure: input.tenure,
      disbursedAt: new Date(),
    });

    const booking = await this.dataSource.transaction(async (manager) => {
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
        status: 'BOOKED',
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

      const disbursement = await this.disbursementService.createDisbursement(
        savedLoan.id,
        savedLoan.amount,
        manager,
      );

      const loanResponse = this.toLoanResponse(savedLoan);

      await this.auditService.createLog(
        {
          ...auditContext,
          entityId: savedLoan.id,
          previousData: null,
          newData: createLoanAuditSnapshot(loanResponse),
        },
        manager,
      );

      return {
        loan: loanResponse,
        disbursement,
      };
    });

    await this.disbursementService.initiateDisbursement(
      booking.disbursement,
      auditContext.correlationId,
    );

    const updatedLoan = await this.getLoanById(booking.loan.id);

    if (!updatedLoan) {
      throw new InternalServerErrorException(
        'Booked loan could not be retrieved',
      );
    }

    return updatedLoan;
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

  /** Returns paginated loans with server-side filtering. */
  async getLoans(query: GetLoansQueryDto): Promise<PaginatedResponse<Loan>> {
    const { page, limit, status, search, partnerId } = query;

    const queryBuilder = this.loanRepository.createQueryBuilder('loan');

    if (status) {
      queryBuilder.andWhere('loan.status = :status', {
        status,
      });
    }

    if (partnerId) {
      queryBuilder.andWhere('loan.partnerId = :partnerId', {
        partnerId,
      });
    }

    const searchTerm = search?.trim();

    if (searchTerm) {
      queryBuilder.andWhere(
        new Brackets((qb) => {
          qb.where('loan.borrowerName ILIKE :search', {
            search: `%${searchTerm}%`,
          }).orWhere('loan.partnerLoanRef ILIKE :search', {
            search: `%${searchTerm}%`,
          });
        }),
      );
    }

    const [loans, total] = await queryBuilder
      .orderBy('loan.createdAt', 'DESC')
      .addOrderBy('loan.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: loans.map((loan) => this.toLoanResponse(loan)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
