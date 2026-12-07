/** Converts paise to formatted Indian rupees. */
export function formatCurrency(amount: number): string {
  return (amount / 100).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
  });
}
