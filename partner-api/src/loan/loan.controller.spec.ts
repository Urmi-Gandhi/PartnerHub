import { Test, TestingModule } from '@nestjs/testing';
import { LoanController } from './loan.controller.js';
import { LoanService } from './loan.service.js';

describe('LoanController', () => {
  let controller: LoanController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [LoanController],
      providers: [
        {
          provide: LoanService,
          useValue: {
            getLoanById: vi.fn(),
            getLenderSplit: vi.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<LoanController>(LoanController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
