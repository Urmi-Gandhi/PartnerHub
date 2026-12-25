import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { parseBusinessEvent } from '../src/event-validator.js';

import { createLoanEvent, createPaymentEvent } from './fixtures.js';

describe('Event validator', () => {
  it('should parse a valid LoanDisbursed event', () => {
    const event = createLoanEvent();

    assert.deepEqual(parseBusinessEvent(JSON.stringify(event)), event);
  });

  it('should parse a valid PaymentAllocated event', () => {
    const event = createPaymentEvent();

    assert.deepEqual(parseBusinessEvent(JSON.stringify(event)), event);
  });

  it('should reject an empty message', () => {
    assert.throws(() => parseBusinessEvent(''), /Empty SQS message body/);
  });

  it('should reject invalid JSON', () => {
    assert.throws(() => parseBusinessEvent('{invalid-json'), SyntaxError);
  });

  it('should reject unsupported event types', () => {
    const event = createLoanEvent();
    event.type = 'UnknownEvent';

    assert.throws(() => parseBusinessEvent(JSON.stringify(event)), /Invalid business event/);
  });

  it('should reject unsupported event versions', () => {
    const event = createLoanEvent();
    event.version = 2;

    assert.throws(() => parseBusinessEvent(JSON.stringify(event)), /Invalid business event/);
  });

  it('should reject a missing partner ID', () => {
    const event = createLoanEvent();
    delete event.partnerId;

    assert.throws(() => parseBusinessEvent(JSON.stringify(event)), /Invalid business event/);
  });

  it('should reject an invalid event timestamp', () => {
    const event = createLoanEvent();
    event.occurredAt = 'invalid-date';

    assert.throws(() => parseBusinessEvent(JSON.stringify(event)), /Invalid business event/);
  });

  for (const amount of [0, -100, 10.5, '100']) {
    it(`should reject invalid amount ${amount}`, () => {
      const event = createLoanEvent();
      event.data.amount = amount;

      assert.throws(() => parseBusinessEvent(JSON.stringify(event)), /Invalid business event/);
    });
  }

  it('should reject a missing disbursement UTR', () => {
    const event = createLoanEvent();
    delete event.data.utr;

    assert.throws(() => parseBusinessEvent(JSON.stringify(event)), /Invalid disbursement event/);
  });

  it('should reject missing payment allocations', () => {
    const event = createPaymentEvent();
    delete event.data.allocations;

    assert.throws(
      () => parseBusinessEvent(JSON.stringify(event)),
      /Invalid payment allocation event/,
    );
  });

  it('should reject an invalid lender allocation', () => {
    const event = createPaymentEvent();
    event.data.allocations[0].amount = -100;

    assert.throws(() => parseBusinessEvent(JSON.stringify(event)), /Invalid lender allocation/);
  });
});
