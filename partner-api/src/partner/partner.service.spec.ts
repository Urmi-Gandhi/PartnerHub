import { Test, TestingModule } from '@nestjs/testing';
import { PartnerService } from './partner.service.js';
import { LoanService } from '../loan/loan.service.js';

describe('PartnerService', () => {
  let service: PartnerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PartnerService,
        {
          provide: LoanService,
          useValue: {
            createLoan: vi.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<PartnerService>(PartnerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
