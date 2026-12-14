import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken, getDataSourceToken } from '@nestjs/typeorm';
import { LoanService } from './loan.service.js';
import { AllocationService } from '../repayment/allocation/allocation.service.js';
import { Loan as LoanEntity } from './entities/loan.entity.js';
import { LenderShare, LenderType } from './entities/lender-share.entity.js';
import { Partner } from '../partner/entities/partner.entity.js';
import type { CreateLoanInput } from './interfaces/loan.interface.js';

describe('LoanService', () => {
  let service: LoanService;

  const mockAllocationService = {
    split: vi.fn(),
    allocate: vi.fn(),
  };

  const mockLoanRepository = {
    findOne: vi.fn(),
    find: vi.fn(),
  };

  const mockLenderShareRepository = {
    find: vi.fn(),
  };

  const mockDataSource = {
    transaction: vi.fn(),
  };

  const mockLoan = {
    id: '11111111-1111-4111-8111-111111111111',
    partnerId: 'b48b8c96-a200-4d87-afe2-6e4125a60cf3',
    borrowerName: 'Rahul Sharma',
    amount: 50000000,
    interestRate: 12,
    tenure: 24,
    status: 'Pending',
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

  const mockManager = {
    findOne: vi.fn(),
    create: vi.fn(),
    save: vi.fn(),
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

    it('should book a loan and both lender shares', async () => {
      mockManager.findOne.mockResolvedValue({
        id: validInput.partnerId,
        isActive: true,
      });

      mockAllocationService.split.mockReturnValue({
        total: 50000000,
        bank: 40000000,
        nbfc: 10000000,
      });

      mockManager.create.mockImplementation((_entity, data) => data);

      mockManager.save
        .mockResolvedValueOnce(mockLoan)
        .mockResolvedValueOnce([]);

      const result = await service.createLoan(validInput);

      expect(result).toEqual(expectedLoanResponse);

      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);

      expect(mockManager.findOne).toHaveBeenCalledWith(Partner, {
        where: { id: validInput.partnerId },
      });

      expect(mockAllocationService.split).toHaveBeenCalledWith(
        validInput.amount,
      );

      expect(mockManager.save).toHaveBeenNthCalledWith(1, LoanEntity, {
        ...validInput,
        status: 'Pending',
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
    });

    it('should reject a negative loan amount', async () => {
      await expect(
        service.createLoan({
          ...validInput,
          amount: -100,
        }),
      ).rejects.toThrow();

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should reject booking when partner does not exist', async () => {
      mockManager.findOne.mockResolvedValue(null);

      await expect(service.createLoan(validInput)).rejects.toThrow('Partner');

      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should reject booking for an inactive partner', async () => {
      mockManager.findOne.mockResolvedValue({
        id: validInput.partnerId,
        isActive: false,
      });

      await expect(service.createLoan(validInput)).rejects.toThrow(
        'Partner is inactive',
      );

      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should propagate an error when saving lender shares fails', async () => {
      mockManager.findOne.mockResolvedValue({
        id: validInput.partnerId,
        isActive: true,
      });

      mockAllocationService.split.mockReturnValue({
        total: 50000000,
        bank: 40000000,
        nbfc: 10000000,
      });

      mockManager.create.mockImplementation((_entity, data) => data);

      mockManager.save
        .mockResolvedValueOnce(mockLoan)
        .mockRejectedValueOnce(new Error('Failed to save lender shares'));

      await expect(service.createLoan(validInput)).rejects.toThrow(
        'Failed to save lender shares',
      );

      expect(mockManager.save).toHaveBeenCalledTimes(2);
    });

    it('should reject a blank partner loan reference', async () => {
      await expect(
        service.createLoan({
          ...validInput,
          partnerLoanRef: '',
        }),
      ).rejects.toThrow();

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should reject a partner loan reference exceeding 100 characters', async () => {
      await expect(
        service.createLoan({
          ...validInput,
          partnerLoanRef: 'A'.repeat(101),
        }),
      ).rejects.toThrow();

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should reject an invalid borrower PAN', async () => {
      await expect(
        service.createLoan({
          ...validInput,
          borrowerPan: 'INVALID',
        }),
      ).rejects.toThrow();

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should reject an empty borrower PAN', async () => {
      await expect(
        service.createLoan({
          ...validInput,
          borrowerPan: '',
        }),
      ).rejects.toThrow();

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });
  });
});
