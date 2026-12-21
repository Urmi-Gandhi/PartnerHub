import type { BankWebhookDto } from '../dto/bank-webhook.dto.js';
import type { BankPaymentWebhookDto } from '../dto/bank-payment-webhook.dto.js';

/** Represents any supported bank webhook payload. */
export type BankWebhookPayload = BankWebhookDto | BankPaymentWebhookDto;

/** Determines whether the webhook represents a payment event. */
export function isPaymentEvent(
  payload: BankWebhookPayload,
): payload is BankPaymentWebhookDto {
  return (
    payload.event === 'payment.received' || payload.event === 'payment.failed'
  );
}
