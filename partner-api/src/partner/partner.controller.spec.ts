import { Test, TestingModule } from '@nestjs/testing';
import { PartnerController } from './partner.controller.js';
import { PartnerService } from './partner.service.js';

describe('PartnerController', () => {
  let controller: PartnerController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PartnerController],
      providers: [
        {
          provide: PartnerService,
          useValue: {
            submitLoan: vi.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<PartnerController>(PartnerController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
