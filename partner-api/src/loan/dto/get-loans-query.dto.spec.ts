import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GetLoansQueryDto } from './get-loans-query.dto.js';

describe('GetLoansQueryDto', () => {
  /** Converts query parameters into a validated DTO. */
  async function validateQuery(input: Record<string, unknown>) {
    const dto = plainToInstance(GetLoansQueryDto, input);
    const errors = await validate(dto);

    return { dto, errors };
  }

  it('should use default pagination values', async () => {
    const { dto, errors } = await validateQuery({});

    expect(errors).toHaveLength(0);
    expect(dto.page).toBe(1);
    expect(dto.limit).toBe(10);
  });

  it('should convert string pagination values into numbers', async () => {
    const { dto, errors } = await validateQuery({
      page: '2',
      limit: '20',
    });

    expect(errors).toHaveLength(0);
    expect(dto.page).toBe(2);
    expect(dto.limit).toBe(20);
  });

  it.each(['0', '-1', '1.5', 'abc', '100001'])(
    'should reject invalid page value: %s',
    async (page) => {
      const { errors } = await validateQuery({ page });

      expect(errors.some((error) => error.property === 'page')).toBe(true);
    },
  );

  it.each(['0', '-1', '1.5', 'abc', '101'])(
    'should reject invalid limit value: %s',
    async (limit) => {
      const { errors } = await validateQuery({ limit });

      expect(errors.some((error) => error.property === 'limit')).toBe(true);
    },
  );

  it.each([
    'BOOKED',
    'DISBURSEMENT_PENDING',
    'DISBURSED',
    'DISBURSE_FAILED',
    'COMPLETED',
  ])('should accept valid loan status: %s', async (status) => {
    const { errors } = await validateQuery({ status });

    expect(errors).toHaveLength(0);
  });

  it('should reject an invalid loan status', async () => {
    const { errors } = await validateQuery({
      status: 'Unknown',
    });

    expect(errors.some((error) => error.property === 'status')).toBe(true);
  });

  it('should accept a valid search term', async () => {
    const { errors } = await validateQuery({
      search: 'Rahul',
    });

    expect(errors).toHaveLength(0);
  });

  it('should reject search terms longer than 100 characters', async () => {
    const { errors } = await validateQuery({
      search: 'a'.repeat(101),
    });

    expect(errors.some((error) => error.property === 'search')).toBe(true);
  });

  it('should accept a valid partner ID', async () => {
    const { errors } = await validateQuery({
      partnerId: 'b48b8c96-a200-4d87-afe2-6e4125a60cf3',
    });

    expect(errors).toHaveLength(0);
  });

  it('should reject an invalid partner ID', async () => {
    const { errors } = await validateQuery({
      partnerId: 'invalid-id',
    });

    expect(errors.some((error) => error.property === 'partnerId')).toBe(true);
  });

  it('should accept combined pagination and filters', async () => {
    const { errors } = await validateQuery({
      page: '2',
      limit: '5',
      status: 'BOOKED',
      search: 'Rahul',
      partnerId: 'b48b8c96-a200-4d87-afe2-6e4125a60cf3',
    });

    expect(errors).toHaveLength(0);
  });
});
