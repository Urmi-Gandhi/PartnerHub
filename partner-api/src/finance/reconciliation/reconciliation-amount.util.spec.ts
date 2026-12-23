import { describe, it, expect } from 'vitest';
import { parseStatementAmount } from './reconciliation-amount.util.js';

describe('parseStatementAmount', () => {
  it.each([
    ['400.00', 40000],
    ['10661.85', 1066185],
    ['10.5', 1050],
    ['100', 10000],
    ['0.01', 1],
    [' 125.50 ', 12550],
    ['0.29', 29],
    ['90071992547409.91', Number.MAX_SAFE_INTEGER],
  ])('converts %s rupees into %s paise', (input, expected) => {
    expect(parseStatementAmount(input)).toBe(expected);
  });

  it.each([
    '',
    'abc',
    '0',
    '0.00',
    '-100',
    '10.555',
    '1,000.00',
    '1e3',
    'Infinity',
    'NaN',
    '90071992547409.92',
  ])('rejects invalid amount "%s"', (input) => {
    expect(() => parseStatementAmount(input)).toThrow(
      'Invalid statement amount',
    );
  });
});
