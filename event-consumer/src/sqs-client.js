import {
  SQSClient,
  GetQueueUrlCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
} from '@aws-sdk/client-sqs';

import { config } from './config.js';

const client = new SQSClient({
  region: config.aws.region,
  endpoint: config.aws.endpoint,

  credentials: {
    accessKeyId: config.aws.accessKeyId,
    secretAccessKey: config.aws.secretAccessKey,
  },

  maxAttempts: 3,
});

/** Resolves the configured SQS queue URL. */
export async function getQueueUrl() {
  const result = await client.send(
    new GetQueueUrlCommand({
      QueueName: config.aws.queueName,
    }),
  );

  if (!result.QueueUrl) {
    throw new Error('SQS queue URL not found');
  }

  return result.QueueUrl;
}

/** Receives a message using SQS long polling. */
export async function receiveMessages(queueUrl) {
  const result = await client.send(
    new ReceiveMessageCommand({
      QueueUrl: queueUrl,
      MaxNumberOfMessages: 1,
      WaitTimeSeconds: 20,
      VisibilityTimeout: 60,
    }),
  );

  return result.Messages ?? [];
}

/** Acknowledges a successfully processed message. */
export async function deleteMessage(queueUrl, receiptHandle) {
  await client.send(
    new DeleteMessageCommand({
      QueueUrl: queueUrl,
      ReceiptHandle: receiptHandle,
    }),
  );
}

/** Releases AWS SDK resources. */
export function closeSqsClient() {
  client.destroy();
}
