import { startConsumer } from './consumer.js';

import { connectDeduplicationStore, closeDeduplicationStore } from './deduplication.service.js';

import { closeSqsClient } from './sqs-client.js';

const controller = new AbortController();

/** Requests graceful consumer shutdown. */
function shutdown() {
  if (controller.signal.aborted) {
    return;
  }

  console.log('[Consumer] Shutdown requested');

  controller.abort();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

try {
  await connectDeduplicationStore();

  console.log('[Consumer] Redis connected');

  await startConsumer(controller.signal);
} catch (error) {
  console.error('[Consumer] Fatal error:', error);

  process.exitCode = 1;
} finally {
  closeSqsClient();
  closeDeduplicationStore();

  console.log('[Consumer] Stopped');
}
