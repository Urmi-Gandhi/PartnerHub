import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken, getDataSourceToken } from '@nestjs/typeorm';
import { LoanService } from './loan.service.js';
import { AllocationService } from '../repayment/allocation/allocation.service.js';
import { Loan as LoanEntity } from './entities/loan.entity.js';
import { LenderShare, LenderType } from './entities/lender-share.entity.js';
import { Partner } from '../partner/entities/partner.entity.js';
import type { CreateLoanInput } from './interfaces/loan.interface.js';
import { AuditService } from '../audit/audit.service.js';
import { AuditActorType } from '../audit/entities/audit-log.entity.js';
import type { AuditContext } from '../audit/interfaces/audit-context.interface.js';
import { Brackets } from 'typeorm';
import type { GetLoansQueryDto } from './dto/get-loans-query.dto.js';
import { DisbursementService } from '../disbursement/disbursement.service.js';
import { EmiCalculatorService } from '../repayment/emi/emi-calculator.service.js';
import { ConflictException } from '@nestjs/common';
import { IdempotencyKey } from '../partner/entities/idempotency-key.entity.js';
import { createLoanRequestHash } from '../partner/utils/idempotency.util.js';

describe('LoanService', () => {
  let service: LoanService;

  const mockAllocationService = {
    split: vi.fn(),
    allocate: vi.fn(),
  };

  const mockLoanRepository = {
    findOne: vi.fn(),
    find: vi.fn(),
    createQueryBuilder: vi.fn(),
  };

  const mockQueryBuilder = {
    andWhere: vi.fn(),
    orderBy: vi.fn(),
    addOrderBy: vi.fn(),
    skip: vi.fn(),
    take: vi.fn(),
    getManyAndCount: vi.fn(),
  };

  const mockLenderShareRepository = {
    find: vi.fn(),
  };

  const mockDataSource = {
    transaction: vi.fn(),
  };

  const mockEmiCalculatorService = {
    validateSchedule: vi.fn(),
  };

  const mockLoan = {
    id: '11111111-1111-4111-8111-111111111111',
    partnerId: 'b48b8c96-a200-4d87-afe2-6e4125a60cf3',
    borrowerName: 'Rahul Sharma',
    amount: 50000000,
    interestRate: 12,
    tenure: 24,
    status: 'BOOKED',
    createdAt: new Date('2026-12-08T09:30:00.000Z'),
    partnerLoanRef: 'PARTNER-LN-001',
    borrowerPan: 'ABCDE1234F',
  };

  const expectedLoanResponse = {
    id: mockLoan.id,
    partnerId: mockLoan.partnerId,
    partnerLoanRef: mockLoan.partnerLoanRef,
    borrowerName: mockLoan.borrowerName,
    amount: mockLoan.amount,
    interestRate: mockLoan.interestRate,
    tenure: mockLoan.tenure,
    status: mockLoan.status,
    createdAt: mockLoan.createdAt.toISOString(),
  };

  const mockIdempotencyQueryBuilder = {
    insert: vi.fn(),
    into: vi.fn(),
    values: vi.fn(),
    orIgnore: vi.fn(),
    execute: vi.fn(),
  };

  const mockAuditService = {
    createLog: vi.fn(),
  };

  const mockDisbursementService = {
    createDisbursement: vi.fn(),
    initiateDisbursement: vi.fn(),
  };

  const mockAuditContext: AuditContext = {
    action: 'CREATE_LOAN',
    entityType: 'Loan',
    actorType: AuditActorType.PARTNER,
    actorId: 'b48b8c96-a200-4d87-afe2-6e4125a60cf3',
    correlationId: '22222222-2222-4222-8222-222222222222',
  };

  const mockManager = {
    findOne: vi.fn(),
    create: vi.fn(),
    save: vi.fn(),
    createQueryBuilder: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LoanService,
        {
          provide: AllocationService,
          useValue: mockAllocationService,
        },
        {
          provide: getRepositoryToken(LoanEntity),
          useValue: mockLoanRepository,
        },
        {
          provide: getRepositoryToken(LenderShare),
          useValue: mockLenderShareRepository,
        },
        {
          provide: getDataSourceToken(),
          useValue: mockDataSource,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
        {
          provide: DisbursementService,
          useValue: mockDisbursementService,
        },
        {
          provide: EmiCalculatorService,
          useValue: mockEmiCalculatorService,
        },
      ],
    }).compile();

    service = module.get<LoanService>(LoanService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getLoanById', () => {
    it('should return a loan when it exists', async () => {
      mockLoanRepository.findOne.mockResolvedValue(mockLoan);

      const result = await service.getLoanById(mockLoan.id);

      expect(result).toEqual(expectedLoanResponse);

      expect(mockLoanRepository.findOne).toHaveBeenCalledWith({
        where: { id: mockLoan.id },
      });
    });

    it('should return undefined when loan does not exist', async () => {
      mockLoanRepository.findOne.mockResolvedValue(null);

      const result = await service.getLoanById(mockLoan.id);

      expect(result).toBeUndefined();
    });
  });

  describe('getLenderSplit', () => {
    it('should return the stored bank and NBFC contributions', async () => {
      mockLoanRepository.findOne.mockResolvedValue(mockLoan);

      mockLenderShareRepository.find.mockResolvedValue([
        {
          loanId: mockLoan.id,
          lenderType: LenderType.BANK,
          percentage: 80,
          amount: 40000000,
        },
        {
          loanId: mockLoan.id,
          lenderType: LenderType.NBFC,
          percentage: 20,
          amount: 10000000,
        },
      ]);

      const result = await service.getLenderSplit(mockLoan.id);

      expect(result).toEqual({
        loanId: mockLoan.id,
        totalAmount: 50000000,
        bank: {
          percentage: 80,
          amount: 40000000,
        },
        nbfc: {
          percentage: 20,
          amount: 10000000,
        },
      });

      expect(mockLenderShareRepository.find).toHaveBeenCalledWith({
        where: { loanId: mockLoan.id },
      });
    });

    it('should return undefined when loan does not exist', async () => {
      mockLoanRepository.findOne.mockResolvedValue(null);

      const result = await service.getLenderSplit(mockLoan.id);

      expect(result).toBeUndefined();

      expect(mockLenderShareRepository.find).not.toHaveBeenCalled();
    });

    it('should throw an error when lender shares are missing', async () => {
      mockLoanRepository.findOne.mockResolvedValue(mockLoan);
      mockLenderShareRepository.find.mockResolvedValue([]);

      await expect(service.getLenderSplit(mockLoan.id)).rejects.toThrow(
        'Lender shares are missing',
      );
    });
  });

  describe('getLoansByPartnerId', () => {
    it('should return loans belonging to a partner', async () => {
      mockLoanRepository.find.mockResolvedValue([mockLoan]);

      const result = await service.getLoansByPartnerId(mockLoan.partnerId);

      expect(result).toEqual([expectedLoanResponse]);

      expect(mockLoanRepository.find).toHaveBeenCalledWith({
        where: { partnerId: mockLoan.partnerId },
        order: { createdAt: 'DESC' },
      });
    });

    it('should return an empty array when no loans exist', async () => {
      mockLoanRepository.find.mockResolvedValue([]);

      const result = await service.getLoansByPartnerId(mockLoan.partnerId);

      expect(result).toEqual([]);
    });
  });

  describe('getLoans', () => {
    beforeEach(() => {
      mockLoanRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      mockQueryBuilder.andWhere.mockReturnValue(mockQueryBuilder);
      mockQueryBuilder.orderBy.mockReturnValue(mockQueryBuilder);
      mockQueryBuilder.addOrderBy.mockReturnValue(mockQueryBuilder);
      mockQueryBuilder.skip.mockReturnValue(mockQueryBuilder);
      mockQueryBuilder.take.mockReturnValue(mockQueryBuilder);

      mockQueryBuilder.getManyAndCount.mockResolvedValue([[mockLoan], 1]);
    });

    it('should return paginated loans', async () => {
      const query: GetLoansQueryDto = {
        page: 1,
        limit: 10,
      };

      const result = await service.getLoans(query);

      expect(result).toEqual({
        data: [expectedLoanResponse],
        pagination: {
          page: 1,
          limit: 10,
          total: 1,
          totalPages: 1,
        },
      });

      expect(mockLoanRepository.createQueryBuilder).toHaveBeenCalledWith(
        'loan',
      );

      expect(mockQueryBuilder.skip).toHaveBeenCalledWith(0);
      expect(mockQueryBuilder.take).toHaveBeenCalledWith(10);
    });

    it('should calculate the correct pagination offset', async () => {
      mockQueryBuilder.getManyAndCount.mockResolvedValue([[mockLoan], 45]);

      const result = await service.getLoans({
        page: 3,
        limit: 10,
      });

      expect(mockQueryBuilder.skip).toHaveBeenCalledWith(20);
      expect(mockQueryBuilder.take).toHaveBeenCalledWith(10);

      expect(result.pagination).toEqual({
        page: 3,
        limit: 10,
        total: 45,
        totalPages: 5,
      });
    });

    it('should filter loans by status', async () => {
      await service.getLoans({
        page: 1,
        limit: 10,
        status: 'BOOKED',
      });

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'loan.status = :status',
        { status: 'BOOKED' },
      );
    });

    it('should filter loans by partner ID', async () => {
      await service.getLoans({
        page: 1,
        limit: 10,
        partnerId: mockLoan.partnerId,
      });

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'loan.partnerId = :partnerId',
        { partnerId: mockLoan.partnerId },
      );
    });

    it('should apply a search filter', async () => {
      await service.getLoans({
        page: 1,
        limit: 10,
        search: 'Rahul',
      });

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        expect.any(Brackets),
      );
    });

    it('should ignore blank search terms', async () => {
      await service.getLoans({
        page: 1,
        limit: 10,
        search: '   ',
      });

      expect(mockQueryBuilder.andWhere).not.toHaveBeenCalled();
    });

    it('should support combined filters', async () => {
      await service.getLoans({
        page: 1,
        limit: 5,
        status: 'BOOKED',
        partnerId: mockLoan.partnerId,
        search: 'Rahul',
      });

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledTimes(3);

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'loan.status = :status',
        { status: 'BOOKED' },
      );

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'loan.partnerId = :partnerId',
        { partnerId: mockLoan.partnerId },
      );

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        expect.any(Brackets),
      );

      expect(mockQueryBuilder.take).toHaveBeenCalledWith(5);
    });

    it('should sort loans by creation date and ID', async () => {
      await service.getLoans({
        page: 1,
        limit: 10,
      });

      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith(
        'loan.createdAt',
        'DESC',
      );

      expect(mockQueryBuilder.addOrderBy).toHaveBeenCalledWith(
        'loan.id',
        'DESC',
      );
    });

    it('should return an empty paginated response when no loans exist', async () => {
      mockQueryBuilder.getManyAndCount.mockResolvedValue([[], 0]);

      const result = await service.getLoans({
        page: 1,
        limit: 10,
      });

      expect(result).toEqual({
        data: [],
        pagination: {
          page: 1,
          limit: 10,
          total: 0,
          totalPages: 0,
        },
      });
    });
  });

  describe('createLoan', () => {
    const validInput: CreateLoanInput = {
      partnerId: mockLoan.partnerId,
      partnerLoanRef: mockLoan.partnerLoanRef,
      borrowerName: mockLoan.borrowerName,
      borrowerPan: mockLoan.borrowerPan,
      amount: mockLoan.amount,
      interestRate: mockLoan.interestRate,
      tenure: mockLoan.tenure,
    };

    beforeEach(() => {
      mockDataSource.transaction.mockImplementation(async (callback) =>
        callback(mockManager),
      );
    });

    it('should book a loan, lender shares and disbursement', async () => {
      mockManager.findOne
        .mockResolvedValueOnce({
          id: validInput.partnerId,
          isActive: true,
        })
        .mockResolvedValueOnce(null);

      mockAllocationService.split.mockReturnValue({
        total: 50000000,
        bank: 40000000,
        nbfc: 10000000,
      });

      mockManager.create.mockImplementation((_entity, data) => data);

      mockManager.save
        .mockResolvedValueOnce(mockLoan)
        .mockResolvedValueOnce([]);

      const mockDisbursement = {
        id: '33333333-3333-4333-8333-333333333333',
        loanId: mockLoan.id,
        amount: mockLoan.amount,
        status: 'Pending',
      };

      mockDisbursementService.createDisbursement.mockResolvedValue(
        mockDisbursement,
      );

      mockDisbursementService.initiateDisbursement.mockResolvedValue(undefined);

      mockLoanRepository.findOne.mockResolvedValue({
        ...mockLoan,
        status: 'DISBURSEMENT_PENDING',
      });

      const result = await service.createLoan(validInput, mockAuditContext);

      expect(result).toEqual({
        ...expectedLoanResponse,
        status: 'DISBURSEMENT_PENDING',
      });

      expect(
        mockDisbursementService.initiateDisbursement,
      ).toHaveBeenCalledExactlyOnceWith(
        mockDisbursement,
        mockAuditContext.correlationId,
      );

      expect(mockLoanRepository.findOne).toHaveBeenCalledWith({
        where: { id: mockLoan.id },
      });

      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);

      expect(mockManager.findOne).toHaveBeenCalledWith(Partner, {
        where: { id: validInput.partnerId },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      expect(mockManager.findOne).toHaveBeenCalledWith(LoanEntity, {
        where: {
          partnerId: validInput.partnerId,
          partnerLoanRef: validInput.partnerLoanRef,
        },
      });

      expect(mockAllocationService.split).toHaveBeenCalledWith(
        validInput.amount,
      );

      expect(mockManager.save).toHaveBeenNthCalledWith(1, LoanEntity, {
        ...validInput,
        status: 'BOOKED',
      });

      expect(mockManager.save).toHaveBeenNthCalledWith(2, LenderShare, [
        {
          loanId: mockLoan.id,
          lenderType: LenderType.BANK,
          percentage: 80,
          amount: 40000000,
        },
        {
          loanId: mockLoan.id,
          lenderType: LenderType.NBFC,
          percentage: 20,
          amount: 10000000,
        },
      ]);

      expect(mockDisbursementService.createDisbursement).toHaveBeenCalledTimes(
        1,
      );

      expect(mockDisbursementService.createDisbursement).toHaveBeenCalledWith(
        mockLoan.id,
        mockLoan.amount,
        mockManager,
      );

      expect(mockAuditService.createLog).toHaveBeenCalledWith(
        {
          ...mockAuditContext,
          entityId: mockLoan.id,
          previousData: null,
          newData: expect.objectContaining({
            id: mockLoan.id,
            amount: mockLoan.amount,
            status: mockLoan.status,
          }),
        },
        mockManager,
      );
    });

    it('should reject a negative loan amount', async () => {
      await expect(
        service.createLoan(
          {
            ...validInput,
            amount: -100,
          },
          mockAuditContext,
        ),
      ).rejects.toThrow();

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should reject booking when partner does not exist', async () => {
      mockManager.findOne.mockResolvedValue(null);

      await expect(
        service.createLoan(validInput, mockAuditContext),
      ).rejects.toThrow('Partner');

      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should reject booking for an inactive partner', async () => {
      mockManager.findOne.mockResolvedValue({
        id: validInput.partnerId,
        isActive: false,
      });

      await expect(
        service.createLoan(validInput, mockAuditContext),
      ).rejects.toThrow('Partner is inactive');

      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should propagate an error when saving lender shares fails', async () => {
      mockManager.findOne
        .mockResolvedValueOnce({
          id: validInput.partnerId,
          isActive: true,
        })
        .mockResolvedValueOnce(null);

      mockAllocationService.split.mockReturnValue({
        total: 50000000,
        bank: 40000000,
        nbfc: 10000000,
      });

      mockManager.create.mockImplementation((_entity, data) => data);

      mockManager.save
        .mockResolvedValueOnce(mockLoan)
        .mockRejectedValueOnce(new Error('Failed to save lender shares'));

      await expect(
        service.createLoan(validInput, mockAuditContext),
      ).rejects.toThrow('Failed to save lender shares');

      expect(mockManager.save).toHaveBeenCalledTimes(2);
    });

    it('should reject a blank partner loan reference', async () => {
      await expect(
        service.createLoan(
          {
            ...validInput,
            partnerLoanRef: '',
          },
          mockAuditContext,
        ),
      ).rejects.toThrow();

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should reject a partner loan reference exceeding 100 characters', async () => {
      await expect(
        service.createLoan(
          {
            ...validInput,
            partnerLoanRef: 'A'.repeat(101),
          },
          mockAuditContext,
        ),
      ).rejects.toThrow();

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should reject an invalid borrower PAN', async () => {
      await expect(
        service.createLoan(
          {
            ...validInput,
            borrowerPan: 'INVALID',
          },
          mockAuditContext,
        ),
      ).rejects.toThrow();

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should reject an empty borrower PAN', async () => {
      await expect(
        service.createLoan(
          {
            ...validInput,
            borrowerPan: '',
          },
          mockAuditContext,
        ),
      ).rejects.toThrow();

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should propagate an error when audit logging fails', async () => {
      mockManager.findOne
        .mockResolvedValueOnce({
          id: validInput.partnerId,
          isActive: true,
        })
        .mockResolvedValueOnce(null);

      mockAllocationService.split.mockReturnValue({
        total: 50000000,
        bank: 40000000,
        nbfc: 10000000,
      });

      mockManager.create.mockImplementation((_entity, data) => data);

      mockManager.save
        .mockResolvedValueOnce(mockLoan)
        .mockResolvedValueOnce([]);

      mockAuditService.createLog.mockRejectedValue(
        new Error('Failed to save audit record'),
      );

      await expect(
        service.createLoan(validInput, mockAuditContext),
      ).rejects.toThrow('Failed to save audit record');

      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
      expect(mockManager.save).toHaveBeenCalledTimes(2);
      expect(mockAuditService.createLog).toHaveBeenCalledTimes(1);

      expect(
        mockDisbursementService.initiateDisbursement,
      ).not.toHaveBeenCalled();
    });

    it('should propagate an error when disbursement creation fails', async () => {
      mockManager.findOne
        .mockResolvedValueOnce({
          id: validInput.partnerId,
          isActive: true,
        })
        .mockResolvedValueOnce(null);

      mockAllocationService.split.mockReturnValue({
        total: 50000000,
        bank: 40000000,
        nbfc: 10000000,
      });

      mockManager.create.mockImplementation((_entity, data) => data);

      mockManager.save
        .mockResolvedValueOnce(mockLoan)
        .mockResolvedValueOnce([]);

      mockDisbursementService.createDisbursement.mockRejectedValue(
        new Error('Failed to create disbursement'),
      );

      await expect(
        service.createLoan(validInput, mockAuditContext),
      ).rejects.toThrow('Failed to create disbursement');

      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);

      expect(mockDisbursementService.createDisbursement).toHaveBeenCalledTimes(
        1,
      );

      expect(mockAuditService.createLog).not.toHaveBeenCalled();

      expect(
        mockDisbursementService.initiateDisbursement,
      ).not.toHaveBeenCalled();
    });

    describe('idempotency', () => {
      const idempotencyKey = 'loan-request-001';

      const mockPartner = {
        id: mockLoan.partnerId,
        isActive: true,
      };

      const mockIdempotencyRecord = {
        id: '44444444-4444-4444-8444-444444444444',
        partnerId: mockLoan.partnerId,
        key: idempotencyKey,
        requestHash: createLoanRequestHash(validInput),
        loanId: mockLoan.id,
        createdAt: new Date(),
      };

      beforeEach(() => {
        mockManager.createQueryBuilder.mockReturnValue(
          mockIdempotencyQueryBuilder,
        );

        mockIdempotencyQueryBuilder.insert.mockReturnThis();
        mockIdempotencyQueryBuilder.into.mockReturnThis();
        mockIdempotencyQueryBuilder.values.mockReturnThis();
        mockIdempotencyQueryBuilder.orIgnore.mockReturnThis();
        mockIdempotencyQueryBuilder.execute.mockResolvedValue({});
      });

      it('should return the existing loan for the same idempotency key', async () => {
        mockManager.findOne
          .mockResolvedValueOnce(mockPartner)
          .mockResolvedValueOnce({ ...mockIdempotencyRecord })
          .mockResolvedValueOnce(mockLoan);

        const result = await service.createLoan(
          validInput,
          mockAuditContext,
          idempotencyKey,
        );

        expect(result).toEqual(expectedLoanResponse);

        expect(mockManager.save).not.toHaveBeenCalled();
        expect(mockAllocationService.split).not.toHaveBeenCalled();
        expect(mockAuditService.createLog).not.toHaveBeenCalled();

        expect(
          mockDisbursementService.createDisbursement,
        ).not.toHaveBeenCalled();

        expect(
          mockDisbursementService.initiateDisbursement,
        ).not.toHaveBeenCalled();
      });

      it('should reject the same key with a different request payload', async () => {
        mockManager.findOne
          .mockResolvedValueOnce(mockPartner)
          .mockResolvedValueOnce({ ...mockIdempotencyRecord });

        await expect(
          service.createLoan(
            {
              ...validInput,
              amount: validInput.amount + 10000,
            },
            mockAuditContext,
            idempotencyKey,
          ),
        ).rejects.toThrow(ConflictException);

        expect(mockManager.save).not.toHaveBeenCalled();

        expect(
          mockDisbursementService.initiateDisbursement,
        ).not.toHaveBeenCalled();
      });

      it('should return the existing loan for a different key with the same loan reference', async () => {
        const newKey = 'loan-request-002';

        const newRecord = {
          ...mockIdempotencyRecord,
          key: newKey,
          loanId: null,
        };

        mockManager.findOne
          .mockResolvedValueOnce(mockPartner)
          .mockResolvedValueOnce(newRecord)
          .mockResolvedValueOnce(mockLoan);

        const result = await service.createLoan(
          validInput,
          mockAuditContext,
          newKey,
        );

        expect(result).toEqual(expectedLoanResponse);

        expect(mockManager.save).toHaveBeenCalledExactlyOnceWith(
          IdempotencyKey,
          {
            ...newRecord,
            loanId: mockLoan.id,
          },
        );

        expect(mockAllocationService.split).not.toHaveBeenCalled();

        expect(
          mockDisbursementService.initiateDisbursement,
        ).not.toHaveBeenCalled();
      });

      it('should reject the same loan reference with different loan details', async () => {
        const modifiedInput = {
          ...validInput,
          amount: validInput.amount + 10000,
        };

        mockManager.findOne
          .mockResolvedValueOnce(mockPartner)
          .mockResolvedValueOnce({
            ...mockIdempotencyRecord,
            requestHash: createLoanRequestHash(modifiedInput),
            loanId: null,
          })
          .mockResolvedValueOnce(mockLoan);

        await expect(
          service.createLoan(modifiedInput, mockAuditContext, idempotencyKey),
        ).rejects.toThrow(ConflictException);

        expect(mockManager.save).not.toHaveBeenCalled();

        expect(
          mockDisbursementService.initiateDisbursement,
        ).not.toHaveBeenCalled();
      });

      it('should return an existing loan even without an idempotency key', async () => {
        mockManager.findOne
          .mockResolvedValueOnce(mockPartner)
          .mockResolvedValueOnce(mockLoan);

        const result = await service.createLoan(validInput, mockAuditContext);

        expect(result).toEqual(expectedLoanResponse);
        expect(mockManager.save).not.toHaveBeenCalled();

        expect(
          mockDisbursementService.initiateDisbursement,
        ).not.toHaveBeenCalled();
      });

      it('should create a new loan and link its idempotency key', async () => {
        const newRecord = {
          ...mockIdempotencyRecord,
          loanId: null,
        };

        const mockDisbursement = {
          id: '33333333-3333-4333-8333-333333333333',
          loanId: mockLoan.id,
          amount: mockLoan.amount,
          status: 'Pending',
        };

        mockManager.findOne
          .mockResolvedValueOnce(mockPartner)
          .mockResolvedValueOnce(newRecord)
          .mockResolvedValueOnce(null);

        mockAllocationService.split.mockReturnValue({
          total: 50000000,
          bank: 40000000,
          nbfc: 10000000,
        });

        mockManager.create.mockImplementation((_entity, data) => data);

        mockManager.save
          .mockResolvedValueOnce(mockLoan)
          .mockResolvedValueOnce({
            ...newRecord,
            loanId: mockLoan.id,
          })
          .mockResolvedValueOnce([]);

        mockDisbursementService.createDisbursement.mockResolvedValue(
          mockDisbursement,
        );

        mockDisbursementService.initiateDisbursement.mockResolvedValue(
          undefined,
        );

        mockLoanRepository.findOne.mockResolvedValue({
          ...mockLoan,
          status: 'DISBURSEMENT_PENDING',
        });

        const result = await service.createLoan(
          validInput,
          mockAuditContext,
          idempotencyKey,
        );

        expect(result).toEqual({
          ...expectedLoanResponse,
          status: 'DISBURSEMENT_PENDING',
        });

        expect(mockIdempotencyQueryBuilder.into).toHaveBeenCalledWith(
          IdempotencyKey,
        );

        expect(mockIdempotencyQueryBuilder.values).toHaveBeenCalledWith({
          partnerId: validInput.partnerId,
          key: idempotencyKey,
          requestHash: createLoanRequestHash(validInput),
          loanId: null,
        });

        expect(mockIdempotencyQueryBuilder.orIgnore).toHaveBeenCalledTimes(1);

        expect(mockIdempotencyQueryBuilder.execute).toHaveBeenCalledTimes(1);

        expect(mockManager.save).toHaveBeenCalledTimes(3);

        expect(mockManager.save).toHaveBeenNthCalledWith(1, LoanEntity, {
          ...validInput,
          status: 'BOOKED',
        });

        expect(mockManager.save).toHaveBeenNthCalledWith(2, IdempotencyKey, {
          ...newRecord,
          loanId: mockLoan.id,
        });

        expect(mockManager.save).toHaveBeenNthCalledWith(
          3,
          LenderShare,
          expect.any(Array),
        );

        expect(mockAuditService.createLog).toHaveBeenCalledTimes(1);

        expect(
          mockDisbursementService.createDisbursement,
        ).toHaveBeenCalledExactlyOnceWith(
          mockLoan.id,
          mockLoan.amount,
          mockManager,
        );

        expect(
          mockDisbursementService.initiateDisbursement,
        ).toHaveBeenCalledExactlyOnceWith(
          mockDisbursement,
          mockAuditContext.correlationId,
        );
      });
    });
  });
});
