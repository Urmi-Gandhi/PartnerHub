import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';

import { isEventProcessed, markEventProcessed } from '../src/deduplication.service.js';

import { config } from '../src/config.js';

describe('Deduplication service', () => {
  it('should return true for a processed event', async () => {
    const store = {
      exists: mock.fn(async () => 1),
    };

    const result = await isEventProcessed('event-1', store);

    assert.equal(result, true);
  });

  it('should return false for an unprocessed event', async () => {
    const store = {
      exists: mock.fn(async () => 0),
    };

    const result = await isEventProcessed('event-1', store);

    assert.equal(result, false);
  });

  it('should use a queue-specific Redis key', async () => {
    const store = {
      exists: mock.fn(async () => 0),
    };

    await isEventProcessed('event-1', store);

    assert.deepEqual(store.exists.mock.calls[0].arguments, [
      `partnerhub:consumer:${config.aws.queueName}:event-1`,
    ]);
  });

  it('should store processed events with an expiration time', async () => {
    const store = {
      set: mock.fn(async () => 'OK'),
    };

    await markEventProcessed('event-1', store);

    assert.deepEqual(store.set.mock.calls[0].arguments, [
      `partnerhub:consumer:${config.aws.queueName}:event-1`,
      '1',
      'EX',
      config.deduplicationTtl,
    ]);
  });

  it('should propagate Redis lookup failures', async () => {
    const store = {
      exists: mock.fn(async () => {
        throw new Error('Redis unavailable');
      }),
    };

    await assert.rejects(() => isEventProcessed('event-1', store), /Redis unavailable/);
  });

  it('should propagate Redis write failures', async () => {
    const store = {
      set: mock.fn(async () => {
        throw new Error('Redis write failed');
      }),
    };

    await assert.rejects(() => markEventProcessed('event-1', store), /Redis write failed/);
  });
});
