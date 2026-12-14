import { Test, TestingModule } from '@nestjs/testing';
import { LoanController } from './loan.controller.js';
import { LoanService } from './loan.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';

describe('LoanController', () => {
  let controller: LoanController;

  const mockLoanService = {
    createLoan: vi.fn(),
    getLoanById: vi.fn(),
    getLenderSplit: vi.fn(),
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

    const result = await controller.createLoan(input, 'TEST-LN-001');

    expect(mockLoanService.createLoan).toHaveBeenCalledWith({
      partnerId: input.partnerId,
      partnerLoanRef: 'TEST-LN-001',
      borrowerName: 'Rahul Sharma',
      borrowerPan: input.borrowerPan,
      amount: input.amount,
      interestRate: input.rate,
      tenure: input.tenure,
    });

    expect(result).toEqual(response);
  });
});
