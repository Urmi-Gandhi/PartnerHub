import { BadRequestException } from '@nestjs/common';
import { ParsePartnerRefPipe } from './parse-partner-ref.pipe.js';

describe('ParsePartnerRefPipe', () => {
  let pipe: ParsePartnerRefPipe;

  beforeEach(() => {
    pipe = new ParsePartnerRefPipe();
  });

  it('should return a valid partner loan reference', () => {
    expect(pipe.transform('PARTNER-LN-001')).toBe('PARTNER-LN-001');
  });

  it('should remove leading and trailing whitespace', () => {
    expect(pipe.transform('  PARTNER-LN-001  ')).toBe('PARTNER-LN-001');
  });

  it('should preserve the original letter casing', () => {
    expect(pipe.transform('Partner-Ln-001')).toBe('Partner-Ln-001');
  });

  it('should reject an empty reference', () => {
    expect(() => pipe.transform('')).toThrow(BadRequestException);
  });

  it('should reject a whitespace-only reference', () => {
    expect(() => pipe.transform('   ')).toThrow(BadRequestException);
  });

  it('should reject a non-string reference', () => {
    expect(() => pipe.transform(12345)).toThrow(BadRequestException);
  });

  it('should reject an undefined reference', () => {
    expect(() => pipe.transform(undefined)).toThrow(BadRequestException);
  });

  it('should accept a reference with exactly 100 characters', () => {
    const reference = 'A'.repeat(100);

    expect(pipe.transform(reference)).toBe(reference);
  });

  it('should reject a reference exceeding 100 characters', () => {
    expect(() => pipe.transform('A'.repeat(101))).toThrow(BadRequestException);
  });
});
