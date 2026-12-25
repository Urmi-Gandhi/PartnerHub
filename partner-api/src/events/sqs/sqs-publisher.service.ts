import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SQSClient,
  GetQueueUrlCommand,
  SendMessageCommand,
} from '@aws-sdk/client-sqs';
import type { BusinessEvent } from '../interfaces/business-event.interface.js';

@Injectable()
export class SqsPublisherService implements OnModuleDestroy {
  private readonly logger = new Logger(SqsPublisherService.name);

  private readonly client: SQSClient;

  private readonly queueName: string;

  private queueUrl: string | undefined;

  constructor(configService: ConfigService) {
    this.queueName = configService.getOrThrow<string>('SQS_QUEUE_NAME');

    this.client = new SQSClient({
      region: configService.getOrThrow<string>('AWS_REGION'),

      endpoint: configService.getOrThrow<string>('SQS_ENDPOINT'),

      credentials: {
        accessKeyId: configService.getOrThrow<string>('AWS_ACCESS_KEY_ID'),

        secretAccessKey: configService.getOrThrow<string>(
          'AWS_SECRET_ACCESS_KEY',
        ),
      },

      maxAttempts: 3,
    });
  }

  /** Resolves and caches the configured SQS queue URL. */
  private async getQueueUrl(): Promise<string> {
    if (this.queueUrl) {
      return this.queueUrl;
    }

    const result = await this.client.send(
      new GetQueueUrlCommand({
        QueueName: this.queueName,
      }),
    );

    if (!result.QueueUrl) {
      throw new Error('SQS queue URL not found');
    }

    this.queueUrl = result.QueueUrl;

    return this.queueUrl;
  }

  /** Publishes a business event to SQS. */
  async publish(event: BusinessEvent): Promise<string> {
    const queueUrl = await this.getQueueUrl();

    const result = await this.client.send(
      new SendMessageCommand({
        QueueUrl: queueUrl,

        MessageBody: JSON.stringify(event),

        MessageAttributes: {
          eventType: {
            DataType: 'String',
            StringValue: event.type,
          },

          eventId: {
            DataType: 'String',
            StringValue: event.id,
          },
        },
      }),
    );

    if (!result.MessageId) {
      throw new Error('SQS message ID not returned');
    }

    this.logger.log(`Published ${event.type}: ${event.id}`);

    return result.MessageId;
  }

  /** Releases AWS SDK resources during shutdown. */
  onModuleDestroy(): void {
    this.client.destroy();
  }
}
