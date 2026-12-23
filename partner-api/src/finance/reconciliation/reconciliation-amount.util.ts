/** Converts a positive rupee amount into integer paise. */
export function parseStatementAmount(value: string): number {
  const normalized = value.trim();

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Invalid statement amount');
  }

  const [rupees, fraction = ''] = normalized.split('.');

  const amount = BigInt(rupees!) * 100n + BigInt(fraction.padEnd(2, '0'));

  if (amount <= 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Invalid statement amount');
  }

  return Number(amount);
}
