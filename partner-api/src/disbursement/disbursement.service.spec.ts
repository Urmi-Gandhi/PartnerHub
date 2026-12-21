import { Test, TestingModule } from '@nestjs/testing';
import type { EntityManager } from 'typeorm';
import { DisbursementService } from './disbursement.service.js';
import {
  Disbursement,
  DisbursementStatus,
} from './entities/disbursement.entity.js';
import { getDataSourceToken } from '@nestjs/typeorm';
import { DisbursementAdapter } from './adapters/disbursement.adapter.js';
import { AuditService } from '../audit/audit.service.js';
import { EmiService } from '../repayment/emi/emi.service.js';

describe('DisbursementService', () => {
  let service: DisbursementService;

  const mockManager = {
    create: vi.fn(),
    save: vi.fn(),
  };

  const loanId = '11111111-1111-4111-8111-111111111111';
  const amount = 50000000;

  const disbursementData = {
    loanId,
    amount,
    status: DisbursementStatus.PENDING,
    utr: null,
    failureReason: null,
    disbursedAt: null,
  };

  const mockDataSource = {
    transaction: vi.fn(),
    getRepository: vi.fn(),
  };

  const mockDisbursementAdapter = {
    initiateDisbursement: vi.fn(),
  };

  const mockAuditService = {
    createLog: vi.fn(),
  };

  const mockEmiService = {
    createSchedule: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DisbursementService,
        {
          provide: getDataSourceToken(),
          useValue: mockDataSource,
        },
        {
          provide: DisbursementAdapter,
          useValue: mockDisbursementAdapter,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
        {
          provide: EmiService,
          useValue: mockEmiService,
        },
      ],
    }).compile();

    service = module.get(DisbursementService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should create and save a pending disbursement', async () => {
    const savedDisbursement = {
      id: '22222222-2222-4222-8222-222222222222',
      ...disbursementData,
    };

    mockManager.create.mockReturnValue(disbursementData);
    mockManager.save.mockResolvedValue(savedDisbursement);

    const result = await service.createDisbursement(
      loanId,
      amount,
      mockManager as unknown as EntityManager,
    );

    expect(mockManager.create).toHaveBeenCalledWith(
      Disbursement,
      disbursementData,
    );

    expect(mockManager.save).toHaveBeenCalledWith(
      Disbursement,
      disbursementData,
    );

    expect(result).toEqual(savedDisbursement);
  });

  it('should propagate database errors', async () => {
    mockManager.create.mockReturnValue(disbursementData);

    mockManager.save.mockRejectedValue(new Error('Database error'));

    await expect(
      service.createDisbursement(
        loanId,
        amount,
        mockManager as unknown as EntityManager,
      ),
    ).rejects.toThrow('Database error');
  });
});
