import { Test, TestingModule } from '@nestjs/testing';
import { AllocationService } from './allocation.service.js';

describe('AllocationService', () => {
  let service: AllocationService;
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      providers: [AllocationService],
    }).compile();

    service = module.get<AllocationService>(AllocationService);
  });

  afterEach(async () => {
    await module.close();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should allocate payments using the waterfall', () => {
    const result = service.allocate({
      paymentAmount: 10000,
      outstandingPenalty: 2000,
      outstandingInterest: 3000,
      outstandingPrincipal: 10000,
    });

    expect(result).toEqual({
      penalty: {
        bank: 1600,
        nbfc: 400,
        total: 2000,
      },
      interest: {
        bank: 2400,
        nbfc: 600,
        total: 3000,
      },
      principal: {
        bank: 4000,
        nbfc: 1000,
        total: 5000,
      },
      totalAllocated: 10000,
      unallocatedAmount: 0,
    });
  });

  it('should return excess payment as unallocated', () => {
    const result = service.allocate({
      paymentAmount: 20000,
      outstandingPenalty: 2000,
      outstandingInterest: 3000,
      outstandingPrincipal: 10000,
    });

    expect(result.totalAllocated).toBe(15000);
    expect(result.unallocatedAmount).toBe(5000);
  });

  it('should split an amount between Bank and NBFC', () => {
    expect(service.split(10000)).toEqual({
      bank: 8000,
      nbfc: 2000,
      total: 10000,
    });
  });

  it('should preserve paise when splitting an amount', () => {
    expect(service.split(101)).toEqual({
      bank: 80,
      nbfc: 21,
      total: 101,
    });
  });

  it('should reject invalid allocation inputs', () => {
    expect(() =>
      service.allocate({
        paymentAmount: -100,
        outstandingPenalty: 0,
        outstandingInterest: 0,
        outstandingPrincipal: 1000,
      }),
    ).toThrow('Amounts must be non-negative integers');
  });

  it('should reject invalid lender split amounts', () => {
    expect(() => service.split(-100)).toThrow(
      'Amount must be a non-negative integer',
    );
  });
});
