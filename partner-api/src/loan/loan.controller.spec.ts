import { Test, TestingModule } from '@nestjs/testing';
import { LoanController } from './loan.controller.js';
import { LoanService } from './loan.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { AuditActorType } from '../audit/entities/audit-log.entity.js';
import type { AuditContext } from '../audit/interfaces/audit-context.interface.js';
import type { GetLoansQueryDto } from './dto/get-loans-query.dto.js';

describe('LoanController', () => {
  let controller: LoanController;

  const mockLoanService = {
    createLoan: vi.fn(),
    getLoanById: vi.fn(),
    getLenderSplit: vi.fn(),
    getLoans: vi.fn(),
  };

  const mockAuditContext: AuditContext = {
    action: 'CREATE_LOAN',
    entityType: 'Loan',
    actorType: AuditActorType.USER,
    actorId: '33333333-3333-4333-8333-333333333333',
    correlationId: '22222222-2222-4222-8222-222222222222',
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [LoanController],
      providers: [
        {
          provide: LoanService,
          useValue: mockLoanService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<LoanController>(LoanController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should map the DTO to the loan service input', async () => {
    const input = {
      partnerId: 'b48b8c96-a200-4d87-afe2-6e4125a60cf3',
      partnerLoanRef: 'TEST-LN-001',
      borrowerName: ' Rahul Sharma ',
      borrowerPan: 'ABCDE1234F',
      amount: 50000000,
      tenure: 24,
      rate: 12,
    };

    const response = {
      id: 'loan-1',
      status: 'Pending',
    };

    mockLoanService.createLoan.mockResolvedValue(response);

    const result = await controller.createLoan(
      input,
      'TEST-LN-001',
      mockAuditContext,
    );

    expect(mockLoanService.createLoan).toHaveBeenCalledWith(
      {
        partnerId: input.partnerId,
        partnerLoanRef: 'TEST-LN-001',
        borrowerName: 'Rahul Sharma',
        borrowerPan: input.borrowerPan,
        amount: input.amount,
        interestRate: input.rate,
        tenure: input.tenure,
      },
      mockAuditContext,
    );

    expect(result).toEqual(response);
  });

  it('should forward pagination parameters to the loan service', async () => {
    const query: GetLoansQueryDto = {
      page: 2,
      limit: 10,
    };

    const response = {
      data: [],
      pagination: {
        page: 2,
        limit: 10,
        total: 0,
        totalPages: 0,
      },
    };

    mockLoanService.getLoans.mockResolvedValue(response);

    const result = await controller.getLoans(query);

    expect(mockLoanService.getLoans).toHaveBeenCalledWith(query);
    expect(result).toEqual(response);
  });

  it('should forward combined filters to the loan service', async () => {
    const query: GetLoansQueryDto = {
      page: 1,
      limit: 5,
      status: 'Pending',
      search: 'Rahul',
      partnerId: 'b48b8c96-a200-4d87-afe2-6e4125a60cf3',
    };

    const response = {
      data: [],
      pagination: {
        page: 1,
        limit: 5,
        total: 0,
        totalPages: 0,
      },
    };

    mockLoanService.getLoans.mockResolvedValue(response);

    const result = await controller.getLoans(query);

    expect(mockLoanService.getLoans).toHaveBeenCalledWith(query);
    expect(result).toEqual(response);
  });
});
