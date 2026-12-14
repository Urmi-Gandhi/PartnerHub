import { Test, TestingModule } from '@nestjs/testing';
import { PartnerController } from './partner.controller.js';
import { PartnerService } from './partner.service.js';
import { CreatePartnerLoanDto } from './dto/create-partner-loan.dto.js';

describe('PartnerController', () => {
  let controller: PartnerController;

  const mockPartnerService = {
    submitLoan: vi.fn(),
    getPartnerLoans: vi.fn(),
  };

  const validInput: CreatePartnerLoanDto = {
    partnerId: 'b48b8c96-a200-4d87-afe2-6e4125a60cf3',
    partnerLoanRef: '  PARTNER-LN-001  ',
    borrowerName: '  Rahul Sharma  ',
    borrowerPan: 'ABCDE1234F',
    amount: 50000000,
    tenure: 24,
    rate: 12,
  };

  const mockLoanResponse = {
    id: '11111111-1111-4111-8111-111111111111',
    partnerId: validInput.partnerId,
    partnerLoanRef: 'PARTNER-LN-001',
    borrowerName: 'Rahul Sharma',
    amount: validInput.amount,
    interestRate: validInput.rate,
    tenure: validInput.tenure,
    status: 'Pending',
    createdAt: '2026-12-08T09:30:00.000Z',
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PartnerController],
      providers: [
        {
          provide: PartnerService,
          useValue: mockPartnerService,
        },
      ],
    }).compile();

    controller = module.get<PartnerController>(PartnerController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should map the DTO to the loan service input', async () => {
    mockPartnerService.submitLoan.mockResolvedValue(mockLoanResponse);

    const result = await controller.submitLoan(validInput, 'PARTNER-LN-001');

    expect(mockPartnerService.submitLoan).toHaveBeenCalledWith({
      partnerId: validInput.partnerId,
      partnerLoanRef: 'PARTNER-LN-001',
      borrowerName: 'Rahul Sharma',
      borrowerPan: validInput.borrowerPan,
      amount: validInput.amount,
      interestRate: validInput.rate,
      tenure: validInput.tenure,
    });

    expect(result).toEqual(mockLoanResponse);
  });

  it('should propagate loan submission errors', async () => {
    mockPartnerService.submitLoan.mockRejectedValue(
      new Error('Loan creation failed'),
    );

    await expect(
      controller.submitLoan(validInput, 'PARTNER-LN-001'),
    ).rejects.toThrow('Loan creation failed');
  });

  it('should return loans belonging to a partner', async () => {
    mockPartnerService.getPartnerLoans.mockResolvedValue([mockLoanResponse]);

    const result = await controller.getPartnerLoans(validInput.partnerId);

    expect(mockPartnerService.getPartnerLoans).toHaveBeenCalledWith(
      validInput.partnerId,
    );

    expect(result).toEqual([mockLoanResponse]);
  });
});
