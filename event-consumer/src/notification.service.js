import { createHmac } from 'node:crypto';
import { config } from './config.js';

/** Converts a business event into a partner notification. */
export function createNotification(event) {
  if (event.type === 'LoanDisbursed') {
    return {
      id: event.id,
      event: 'disbursement.success',
      data: {
        loanId: event.data.loanId,
        partnerLoanRef: event.data.partnerLoanRef,
        status: 'DISBURSED',
        amount: event.data.amount,
        utr: event.data.utr,
      },
      createdAt: event.occurredAt,
    };
  }

  if (event.type === 'PaymentAllocated') {
    return {
      id: event.id,
      event: 'payment.allocated',
      data: {
        ...event.data,
        partnerId: event.partnerId,
      },
      createdAt: event.occurredAt,
    };
  }

  throw new Error(`Unsupported event: ${event.type}`);
}

/** Signs a notification using HMAC-SHA256. */
export function signNotification(body, secret) {
  return createHmac('sha256', secret).update(body).digest('hex');
}

/** Sends a signed webhook notification to the partner. */
export async function notifyPartner(event, fetchClient = fetch) {
  const notification = createNotification(event);

  const body = JSON.stringify(notification);

  const signature = signNotification(body, config.partner.webhookSecret);

  const response = await fetchClient(config.partner.webhookUrl, {
    method: 'POST',

    headers: {
      'Content-Type': 'application/json',
      'x-webhook-signature': signature,
      'x-event-id': event.id,
    },

    body,

    redirect: 'error',

    signal: AbortSignal.timeout(config.partner.timeoutMs),
  });

  await response.body?.cancel();

  if (!response.ok) {
    throw new Error(`Partner notification failed: HTTP ${response.status}`);
  }

  console.log(`[Notification] Delivered ${event.type}: ${event.id}`);
}
