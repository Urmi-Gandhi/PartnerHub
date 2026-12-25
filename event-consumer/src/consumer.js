import { setTimeout as delay } from 'node:timers/promises';

import { getQueueUrl, receiveMessages, deleteMessage } from './sqs-client.js';

import { parseBusinessEvent } from './event-validator.js';

import { isEventProcessed, markEventProcessed } from './deduplication.service.js';

import { notifyPartner } from './notification.service.js';

const defaultDependencies = {
  isEventProcessed,
  markEventProcessed,
  notifyPartner,
  deleteMessage,
};
/** Processes and acknowledges an individual SQS message. */
export async function processMessage(queueUrl, message, dependencies = defaultDependencies) {
  if (!message.ReceiptHandle) {
    throw new Error('Missing SQS receipt handle');
  }

  const event = parseBusinessEvent(message.Body);

  console.log(`[Consumer] Received ${event.type}: ${event.id}`);

  const alreadyProcessed = await dependencies.isEventProcessed(event.id);

  if (alreadyProcessed) {
    console.log(`[Consumer] Skipping duplicate: ${event.id}`);

    await dependencies.deleteMessage(queueUrl, message.ReceiptHandle);

    return;
  }

  await dependencies.notifyPartner(event);

  await dependencies.markEventProcessed(event.id);

  await dependencies.deleteMessage(queueUrl, message.ReceiptHandle);

  console.log(`[Consumer] Acknowledged ${event.id}`);
}
/** Continuously polls SQS until shutdown is requested. */
export async function startConsumer(signal) {
  const queueUrl = await getQueueUrl();

  console.log(`[Consumer] Listening on ${queueUrl}`);

  while (!signal.aborted) {
    try {
      const messages = await receiveMessages(queueUrl);

      for (const message of messages) {
        try {
          await processMessage(queueUrl, message);
        } catch (error) {
          console.error(
            `[Consumer] Message processing failed: ${message.MessageId}`,
            error.message,
          );
        }
      }
    } catch (error) {
      console.error('[Consumer] Polling failed:', error.message);

      if (!signal.aborted) {
        await delay(2000);
      }
    }
  }
}
