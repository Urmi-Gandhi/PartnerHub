/** Returns the previous completed calendar date in UTC. */
export function getPreviousSettlementDate(now: Date = new Date()): string {
  const previousDate = new Date(now);

  previousDate.setUTCDate(previousDate.getUTCDate() - 1);

  return previousDate.toISOString().slice(0, 10);
}

/** Returns the UTC boundaries of a settlement date. */
export function getSettlementDateRange(settlementDate: string): {
  start: Date;
  end: Date;
} {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(settlementDate)) {
    throw new Error('Invalid settlement date.');
  }

  const start = new Date(`${settlementDate}T00:00:00.000Z`);

  if (
    Number.isNaN(start.getTime()) ||
    start.toISOString().slice(0, 10) !== settlementDate
  ) {
    throw new Error('Invalid settlement date.');
  }

  const end = new Date(start);

  end.setUTCDate(end.getUTCDate() + 1);

  return { start, end };
}
