import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreatePartnerLoanDto } from './create-partner-loan.dto.js';

describe('CreatePartnerLoanDto', () => {
  const validInput = {
    partnerId: 'b48b8c96-a200-4d87-afe2-6e4125a60cf3',
    partnerLoanRef: 'PARTNER-LN-001',
    borrowerName: 'Rahul Sharma',
    borrowerPan: 'ABCDE1234F',
    amount: 50000000,
    tenure: 24,
    rate: 12,
  };

  /** Converts input into a DTO instance and validates it. */
  async function validateInput(input: Record<string, unknown>) {
    const dto = plainToInstance(CreatePartnerLoanDto, input);

    return validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
  }

  it('should accept valid loan details', async () => {
    const errors = await validateInput(validInput);

    expect(errors).toHaveLength(0);
  });

  it.each([
    ['partnerId', 'invalid-uuid'],
    ['partnerLoanRef', ''],
    ['partnerLoanRef', '   '],
    ['partnerLoanRef', 'A'.repeat(101)],
    ['borrowerName', ''],
    ['borrowerName', '   '],
    ['borrowerPan', 'INVALID'],
    ['borrowerPan', ''],
    ['amount', -100],
    ['amount', 0],
    ['amount', 100.5],
    ['amount', '500000'],
    ['tenure', 0],
    ['tenure', 12.5],
    ['rate', -1],
    ['rate', 1000],
    ['rate', 12.123],
  ])('should reject invalid %s: %s', async (field, value) => {
    const errors = await validateInput({
      ...validInput,
      [field]: value,
    });

    expect(errors.some((error) => error.property === field)).toBe(true);
  });

  it('should reject a missing mandatory field', async () => {
    const errors = await validateInput({
      ...validInput,
      borrowerPan: undefined,
    });

    expect(errors.some((error) => error.property === 'borrowerPan')).toBe(true);
  });

  it('should reject unexpected properties', async () => {
    const errors = await validateInput({
      ...validInput,
      status: 'Disbursed',
    });

    expect(errors.some((error) => error.property === 'status')).toBe(true);
  });

  it('should return errors for multiple invalid fields', async () => {
    const errors = await validateInput({
      ...validInput,
      borrowerPan: 'INVALID',
      amount: -100,
      tenure: 0,
    });

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['borrowerPan', 'amount', 'tenure']),
    );
  });
});
