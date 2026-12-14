import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { PartnerController } from './partner.controller.js';
import { PartnerService } from './partner.service.js';
import { PartnerApiKeyGuard } from './guards/partner-api-key.guard.js';
import type { PartnerRequest } from './interfaces/partner-request.interface.js';

describe('PartnerController', () => {
  let controller: PartnerController;

  const partnerId = 'b48b8c96-a200-4d87-afe2-6e4125a60cf3';

  const otherPartnerId = '11111111-1111-4111-8111-111111111111';

  const request = {
    partner: {
      id: partnerId,
      name: 'Demo Lending Partner',
    },
  } as PartnerRequest;

  const input = {
    partnerId,
    partnerLoanRef: 'TEST-LN-001',
    borrowerName: ' Rahul Sharma ',
    borrowerPan: 'ABCDE1234F',
    amount: 50000000,
    tenure: 24,
    rate: 12,
  };

  const mockPartnerService = {
    submitLoan: vi.fn(),
    getPartnerLoans: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PartnerController],
      providers: [
        {
          provide: PartnerService,
          useValue: mockPartnerService,
        },
      ],
    })
      .overrideGuard(PartnerApiKeyGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<PartnerController>(PartnerController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should map the DTO to the loan service input', async () => {
    const response = {
      id: 'loan-1',
      status: 'Pending',
    };

    mockPartnerService.submitLoan.mockResolvedValue(response);

    const result = await controller.submitLoan(input, 'TEST-LN-001', request);

    expect(mockPartnerService.submitLoan).toHaveBeenCalledWith({
      partnerId,
      partnerLoanRef: 'TEST-LN-001',
      borrowerName: 'Rahul Sharma',
      borrowerPan: input.borrowerPan,
      amount: input.amount,
      interestRate: input.rate,
      tenure: input.tenure,
    });

    expect(result).toEqual(response);
  });

  it('should propagate loan submission errors', async () => {
    mockPartnerService.submitLoan.mockRejectedValue(
      new Error('Loan creation failed'),
    );

    await expect(
      controller.submitLoan(input, 'TEST-LN-001', request),
    ).rejects.toThrow('Loan creation failed');
  });

  it('should return loans belonging to a partner', async () => {
    const loans = [
      {
        id: 'loan-1',
        partnerId,
      },
    ];

    mockPartnerService.getPartnerLoans.mockResolvedValue(loans);

    const result = await controller.getPartnerLoans(partnerId, request);

    expect(mockPartnerService.getPartnerLoans).toHaveBeenCalledWith(partnerId);

    expect(result).toEqual(loans);
  });

  it('should prevent access to another partner loans', async () => {
    await expect(
      controller.getPartnerLoans(otherPartnerId, request),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPartnerService.getPartnerLoans).not.toHaveBeenCalled();
  });

  it('should prevent creating loans for another partner', async () => {
    await expect(
      controller.submitLoan(
        {
          ...input,
          partnerId: otherPartnerId,
        },
        'TEST-LN-001',
        request,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockPartnerService.submitLoan).not.toHaveBeenCalled();
  });
});
