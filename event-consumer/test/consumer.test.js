import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';

import { processMessage } from '../src/consumer.js';

import { createPaymentEvent, createMessage } from './fixtures.js';

const QUEUE_URL = 'http://localhost:4566/test-queue';

/** Creates isolated mock dependencies for each test. */
function createDependencies() {
  return {
    isEventProcessed: mock.fn(async () => false),
    notifyPartner: mock.fn(async () => {}),
    markEventProcessed: mock.fn(async () => {}),
    deleteMessage: mock.fn(async () => {}),
  };
}

describe('Consumer message processing', () => {
  it('should process and acknowledge a valid message', async () => {
    const event = createPaymentEvent();
    const message = createMessage(event);
    const dependencies = createDependencies();

    await processMessage(QUEUE_URL, message, dependencies);

    assert.deepEqual(dependencies.isEventProcessed.mock.calls[0].arguments, [event.id]);

    assert.deepEqual(dependencies.notifyPartner.mock.calls[0].arguments, [event]);

    assert.deepEqual(dependencies.markEventProcessed.mock.calls[0].arguments, [event.id]);

    assert.deepEqual(dependencies.deleteMessage.mock.calls[0].arguments, [
      QUEUE_URL,
      message.ReceiptHandle,
    ]);
  });

  it('should execute processing operations in the correct order', async () => {
    const operations = [];

    const dependencies = {
      isEventProcessed: async () => {
        operations.push('check');
        return false;
      },
      notifyPartner: async () => {
        operations.push('notify');
      },
      markEventProcessed: async () => {
        operations.push('mark');
      },
      deleteMessage: async () => {
        operations.push('delete');
      },
    };

    await processMessage(QUEUE_URL, createMessage(createPaymentEvent()), dependencies);

    assert.deepEqual(operations, ['check', 'notify', 'mark', 'delete']);
  });

  it('should skip duplicate events and acknowledge the message', async () => {
    const dependencies = createDependencies();

    dependencies.isEventProcessed.mock.mockImplementation(async () => true);

    await processMessage(QUEUE_URL, createMessage(createPaymentEvent()), dependencies);

    assert.equal(dependencies.notifyPartner.mock.callCount(), 0);

    assert.equal(dependencies.markEventProcessed.mock.callCount(), 0);

    assert.equal(dependencies.deleteMessage.mock.callCount(), 1);
  });

  it('should not acknowledge a failed notification', async () => {
    const dependencies = createDependencies();

    dependencies.notifyPartner.mock.mockImplementation(async () => {
      throw new Error('Partner unavailable');
    });

    await assert.rejects(
      () => processMessage(QUEUE_URL, createMessage(createPaymentEvent()), dependencies),
      /Partner unavailable/,
    );

    assert.equal(dependencies.markEventProcessed.mock.callCount(), 0);

    assert.equal(dependencies.deleteMessage.mock.callCount(), 0);
  });

  it('should not acknowledge when Redis lookup fails', async () => {
    const dependencies = createDependencies();

    dependencies.isEventProcessed.mock.mockImplementation(async () => {
      throw new Error('Redis unavailable');
    });

    await assert.rejects(
      () => processMessage(QUEUE_URL, createMessage(createPaymentEvent()), dependencies),
      /Redis unavailable/,
    );

    assert.equal(dependencies.notifyPartner.mock.callCount(), 0);

    assert.equal(dependencies.deleteMessage.mock.callCount(), 0);
  });

  it('should not acknowledge when marking the event fails', async () => {
    const dependencies = createDependencies();

    dependencies.markEventProcessed.mock.mockImplementation(async () => {
      throw new Error('Redis write failed');
    });

    await assert.rejects(
      () => processMessage(QUEUE_URL, createMessage(createPaymentEvent()), dependencies),
      /Redis write failed/,
    );

    assert.equal(dependencies.notifyPartner.mock.callCount(), 1);

    assert.equal(dependencies.deleteMessage.mock.callCount(), 0);
  });

  it('should skip notification on retry after acknowledgement failure', async () => {
    const dependencies = createDependencies();
    const message = createMessage(createPaymentEvent());

    let processed = false;

    dependencies.isEventProcessed.mock.mockImplementation(async () => processed);

    dependencies.markEventProcessed.mock.mockImplementation(async () => {
      processed = true;
    });

    dependencies.deleteMessage.mock.mockImplementationOnce(async () => {
      throw new Error('SQS delete failed');
    });

    await assert.rejects(
      () => processMessage(QUEUE_URL, message, dependencies),
      /SQS delete failed/,
    );

    await processMessage(QUEUE_URL, message, dependencies);

    assert.equal(dependencies.notifyPartner.mock.callCount(), 1);

    assert.equal(dependencies.markEventProcessed.mock.callCount(), 1);

    assert.equal(dependencies.deleteMessage.mock.callCount(), 2);
  });

  it('should reject a missing receipt handle', async () => {
    const dependencies = createDependencies();
    const message = createMessage(createPaymentEvent());

    delete message.ReceiptHandle;

    await assert.rejects(
      () => processMessage(QUEUE_URL, message, dependencies),
      /Missing SQS receipt handle/,
    );

    assert.equal(dependencies.isEventProcessed.mock.callCount(), 0);
  });

  it('should not process or acknowledge invalid JSON', async () => {
    const dependencies = createDependencies();

    const message = {
      ReceiptHandle: 'receipt-1',
      Body: '{invalid-json',
    };

    await assert.rejects(() => processMessage(QUEUE_URL, message, dependencies), SyntaxError);

    assert.equal(dependencies.isEventProcessed.mock.callCount(), 0);

    assert.equal(dependencies.notifyPartner.mock.callCount(), 0);

    assert.equal(dependencies.deleteMessage.mock.callCount(), 0);
  });
});
