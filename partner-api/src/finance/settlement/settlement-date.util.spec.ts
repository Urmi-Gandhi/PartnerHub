import {
  getPreviousSettlementDate,
  getSettlementDateRange,
} from './settlement-date.util.js';

describe('Settlement date utilities', () => {
  describe('getPreviousSettlementDate', () => {
    it('should return the previous UTC date', () => {
      expect(
        getPreviousSettlementDate(new Date('2026-12-22T01:00:00.000Z')),
      ).toBe('2026-12-21');
    });

    it('should handle month boundaries', () => {
      expect(
        getPreviousSettlementDate(new Date('2026-12-01T01:00:00.000Z')),
      ).toBe('2026-11-30');
    });

    it('should handle year boundaries', () => {
      expect(
        getPreviousSettlementDate(new Date('2027-01-01T01:00:00.000Z')),
      ).toBe('2026-12-31');
    });

    it('should handle leap years', () => {
      expect(
        getPreviousSettlementDate(new Date('2028-03-01T01:00:00.000Z')),
      ).toBe('2028-02-29');
    });
  });

  describe('getSettlementDateRange', () => {
    it('should return UTC start and end boundaries', () => {
      expect(getSettlementDateRange('2026-12-21')).toEqual({
        start: new Date('2026-12-21T00:00:00.000Z'),
        end: new Date('2026-12-22T00:00:00.000Z'),
      });
    });

    it('should handle year boundaries', () => {
      expect(getSettlementDateRange('2026-12-31')).toEqual({
        start: new Date('2026-12-31T00:00:00.000Z'),
        end: new Date('2027-01-01T00:00:00.000Z'),
      });
    });

    it.each([
      '',
      'invalid-date',
      '2026-02-30',
      '2026-13-01',
      '2026-12-32',
      '21-12-2026',
      '2026-12-21T00:00:00Z',
    ])('should reject invalid date: %s', (date) => {
      expect(() => getSettlementDateRange(date)).toThrow(
        'Invalid settlement date.',
      );
    });
  });
});
