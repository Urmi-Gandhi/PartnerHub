import type { ValueTransformer } from 'typeorm';

/** Converts PostgreSQL bigint amounts into safe integer paise. */
export const moneyTransformer: ValueTransformer = {
  to(value: number): number {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error('Invalid monetary amount.');
    }

    return value;
  },

  from(value: string): number {
    const amount = Number(value);

    if (!Number.isSafeInteger(amount) || amount < 0) {
      throw new Error('Invalid monetary amount.');
    }

    return amount;
  },
};
