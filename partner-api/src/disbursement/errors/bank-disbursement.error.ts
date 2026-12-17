export class BankDisbursementError extends Error {
  constructor(
    message: string,
    public readonly outcomeUncertain: boolean,
  ) {
    super(message);
    this.name = 'BankDisbursementError';
  }
}
