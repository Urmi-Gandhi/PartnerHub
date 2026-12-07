import { Test, TestingModule } from '@nestjs/testing';
import { LoanService } from './loan.service.js';
import { AllocationService } from '../repayment/allocation/allocation.service.js';

describe('LoanService', () => {
  let service: LoanService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LoanService,
        {
          provide: AllocationService,
          useValue: {
            split: vi.fn(),
            allocate: vi.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<LoanService>(LoanService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
