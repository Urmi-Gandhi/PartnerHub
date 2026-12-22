import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ParseIdempotencyKeyPipe } from './parse-idempotency-key.pipe.js';

describe('ParseIdempotencyKeyPipe', () => {
  const pipe = new ParseIdempotencyKeyPipe();

  it('should accept a valid idempotency key', () => {
    expect(pipe.transform('loan-request-001')).toBe('loan-request-001');
  });

  it('should accept a UUID as an idempotency key', () => {
    const key = '550e8400-e29b-41d4-a716-446655440000';

    expect(pipe.transform(key)).toBe(key);
  });

  it.each([undefined, null, '', '   ', 123, ['key-1', 'key-2']])(
    'should reject invalid or missing key: %s',
    (value) => {
      expect(() => pipe.transform(value)).toThrow(BadRequestException);
    },
  );

  it('should accept a key containing exactly 255 characters', () => {
    const key = 'a'.repeat(255);

    expect(pipe.transform(key)).toBe(key);
  });

  it('should reject keys longer than 255 characters', () => {
    expect(() => pipe.transform('a'.repeat(256))).toThrow(BadRequestException);
  });

  it('should reject keys containing spaces', () => {
    expect(() => pipe.transform('loan request 001')).toThrow(
      BadRequestException,
    );
  });

  it('should reject keys containing unsupported characters', () => {
    expect(() => pipe.transform('loan@request#001')).toThrow(
      BadRequestException,
    );
  });
});
