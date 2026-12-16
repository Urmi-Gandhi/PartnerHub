import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuditService } from './audit.service.js';
import { AuditLog, AuditActorType } from './entities/audit-log.entity.js';
import type { CreateAuditLogInput } from './interfaces/create-audit-log.interface.js';
import type { EntityManager } from 'typeorm';

describe('AuditService', () => {
  let service: AuditService;

  const mockAuditRepository = {
    create: vi.fn(),
    save: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditService,
        {
          provide: getRepositoryToken(AuditLog),
          useValue: mockAuditRepository,
        },
      ],
    }).compile();

    service = module.get<AuditService>(AuditService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should create and save an audit record', async () => {
    const input: CreateAuditLogInput = {
      action: 'CREATE_LOAN',
      entityType: 'Loan',
      entityId: '11111111-1111-4111-8111-111111111111',
      actorType: AuditActorType.PARTNER,
      actorId: 'partner-1',
      previousData: null,
      newData: {
        amount: 50000000,
        status: 'Pending',
      },
      correlationId: '22222222-2222-4222-8222-222222222222',
    };

    const savedLog = {
      ...input,
      id: 'audit-1',
      createdAt: new Date(),
    };

    mockAuditRepository.create.mockReturnValue(input);
    mockAuditRepository.save.mockResolvedValue(savedLog);

    const result = await service.createLog(input);

    expect(mockAuditRepository.create).toHaveBeenCalledWith(input);

    expect(mockAuditRepository.save).toHaveBeenCalledWith(input);

    expect(result).toEqual(savedLog);
  });

  it('should use the transaction manager when provided', async () => {
    const input: CreateAuditLogInput = {
      action: 'CREATE_LOAN',
      entityType: 'Loan',
      entityId: '11111111-1111-4111-8111-111111111111',
      actorType: AuditActorType.PARTNER,
      actorId: 'partner-1',
      previousData: null,
      newData: {
        amount: 50000000,
        status: 'Pending',
      },
      correlationId: '22222222-2222-4222-8222-222222222222',
    };

    const savedLog = {
      ...input,
      id: 'audit-1',
      createdAt: new Date(),
    };

    const transactionRepository = {
      create: vi.fn().mockReturnValue(input),
      save: vi.fn().mockResolvedValue(savedLog),
    };

    const mockManager = {
      getRepository: vi.fn().mockReturnValue(transactionRepository),
    };

    const result = await service.createLog(
      input,
      mockManager as unknown as EntityManager,
    );

    expect(mockManager.getRepository).toHaveBeenCalledWith(AuditLog);

    expect(transactionRepository.create).toHaveBeenCalledWith(input);
    expect(transactionRepository.save).toHaveBeenCalledWith(input);

    expect(mockAuditRepository.create).not.toHaveBeenCalled();
    expect(mockAuditRepository.save).not.toHaveBeenCalled();

    expect(result).toEqual(savedLog);
  });

  it('should propagate an error when saving an audit record fails', async () => {
    const input: CreateAuditLogInput = {
      action: 'CREATE_LOAN',
      entityType: 'Loan',
      entityId: '11111111-1111-4111-8111-111111111111',
      actorType: AuditActorType.SYSTEM,
      actorId: null,
      previousData: null,
      newData: { status: 'Pending' },
      correlationId: null,
    };

    mockAuditRepository.create.mockReturnValue(input);

    mockAuditRepository.save.mockRejectedValue(
      new Error('Failed to save audit record'),
    );

    await expect(service.createLog(input)).rejects.toThrow(
      'Failed to save audit record',
    );
  });
});
