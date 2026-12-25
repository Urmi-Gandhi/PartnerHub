import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';

import {
  createNotification,
  signNotification,
  notifyPartner,
} from '../src/notification.service.js';

import { config } from '../src/config.js';

import { createLoanEvent, createPaymentEvent } from './fixtures.js';

describe('Notification service', () => {
  it('should create a disbursement notification', () => {
    const event = createLoanEvent();

    assert.deepEqual(createNotification(event), {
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
    });
  });

  it('should create a payment allocation notification', () => {
    const event = createPaymentEvent();

    assert.deepEqual(createNotification(event), {
      id: event.id,
      event: 'payment.allocated',
      data: {
        ...event.data,
        partnerId: event.partnerId,
      },
      createdAt: event.occurredAt,
    });
  });

  it('should reject unsupported notification types', () => {
    const event = createLoanEvent();
    event.type = 'UnknownEvent';

    assert.throws(() => createNotification(event), /Unsupported event/);
  });

  it('should generate the expected HMAC-SHA256 signature', () => {
    const signature = signNotification('The quick brown fox jumps over the lazy dog', 'key');

    assert.equal(signature, 'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
  });

  it('should generate different signatures for different secrets', () => {
    assert.notEqual(
      signNotification('payload', 'secret-1'),
      signNotification('payload', 'secret-2'),
    );
  });

  it('should send a signed partner notification', async () => {
    const event = createPaymentEvent();

    const cancel = mock.fn(async () => {});

    const fetchClient = mock.fn(async () => ({
      ok: true,
      status: 200,
      body: { cancel },
    }));

    await notifyPartner(event, fetchClient);

    assert.equal(fetchClient.mock.callCount(), 1);

    const [url, options] = fetchClient.mock.calls[0].arguments;

    assert.equal(url, config.partner.webhookUrl);
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');

    assert.equal(options.headers['Content-Type'], 'application/json');

    assert.equal(options.headers['x-event-id'], event.id);

    assert.equal(
      options.headers['x-webhook-signature'],
      signNotification(options.body, config.partner.webhookSecret),
    );

    assert.deepEqual(JSON.parse(options.body), createNotification(event));

    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(cancel.mock.callCount(), 1);
  });

  it('should reject unsuccessful HTTP responses', async () => {
    const fetchClient = mock.fn(async () => ({
      ok: false,
      status: 503,
      body: null,
    }));

    await assert.rejects(
      () => notifyPartner(createLoanEvent(), fetchClient),
      /Partner notification failed: HTTP 503/,
    );
  });

  it('should propagate network failures', async () => {
    const fetchClient = mock.fn(async () => {
      throw new Error('Network unavailable');
    });

    await assert.rejects(
      () => notifyPartner(createLoanEvent(), fetchClient),
      /Network unavailable/,
    );
  });
});
