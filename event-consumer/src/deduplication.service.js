import Redis from 'ioredis';
import { config } from './config.js';

const redis = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  connectTimeout: 5000,
});

redis.on('error', (error) => {
  console.error('[Redis]', error.message);
});

/** Builds a queue-specific event deduplication key. */
function getKey(eventId) {
  return `partnerhub:consumer:${config.aws.queueName}:${eventId}`;
}

/** Connects to the deduplication store. */
export async function connectDeduplicationStore() {
  await redis.connect();
}

/** Checks whether the event was already delivered. */
export async function isEventProcessed(eventId, store = redis) {
  const result = await store.exists(getKey(eventId));

  return result === 1;
}

/** Records successful notification delivery. */
export async function markEventProcessed(eventId, store = redis) {
  await store.set(getKey(eventId), '1', 'EX', config.deduplicationTtl);
}
/** Closes the Redis connection. */
export function closeDeduplicationStore() {
  redis.disconnect();
}
