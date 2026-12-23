import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { FinanceController } from './finance.controller.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { SettlementService } from './settlement/settlement.service.js';
import { SettlementQueueService } from './settlement/settlement-queue.service.js';

describe('FinanceController', () => {
  let controller: FinanceController;

  const getSettlements = vi.fn();
  const enqueueSettlement = vi.fn();

  beforeEach(async () => {
    vi.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [FinanceController],
      providers: [
        {
          provide: SettlementService,
          useValue: { getSettlements },
        },
        {
          provide: SettlementQueueService,
          useValue: { enqueueSettlement },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<FinanceController>(FinanceController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return empty settlement data', async () => {
    getSettlements.mockResolvedValue([]);

    expect(await controller.getSettlements()).toEqual({
      message: 'Finance access granted',
      settlements: [],
    });
  });

  it('should return existing settlement records', async () => {
    const settlements = [
      {
        settlementDate: '2026-12-21',
        lenderType: 'BANK',
        principalAmount: 80000,
        interestAmount: 8000,
      },
    ];

    getSettlements.mockResolvedValue(settlements);

    expect(await controller.getSettlements()).toEqual({
      message: 'Finance access granted',
      settlements,
    });

    expect(getSettlements).toHaveBeenCalledOnce();
  });

  it('should queue settlement for a completed date', async () => {
    enqueueSettlement.mockResolvedValue('settlement-2020-01-01');

    expect(
      await controller.generateSettlement({
        settlementDate: '2020-01-01',
      }),
    ).toEqual({
      message: 'Settlement job queued',
      jobId: 'settlement-2020-01-01',
      settlementDate: '2020-01-01',
    });

    expect(enqueueSettlement).toHaveBeenCalledWith('2020-01-01');
  });

  it('should reject a future settlement date', async () => {
    await expect(
      controller.generateSettlement({
        settlementDate: '2099-01-01',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(enqueueSettlement).not.toHaveBeenCalled();
  });

  it('should reject the current UTC date', async () => {
    const today = new Date().toISOString().slice(0, 10);

    await expect(
      controller.generateSettlement({
        settlementDate: today,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(enqueueSettlement).not.toHaveBeenCalled();
  });
});
