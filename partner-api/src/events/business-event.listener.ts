import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { BUSINESS_EVENT_TOPIC } from './events.constants.js';
import { SqsPublisherService } from './sqs/sqs-publisher.service.js';
import type { BusinessEvent } from './interfaces/business-event.interface.js';

@Injectable()
export class BusinessEventListener {
  private readonly logger = new Logger(BusinessEventListener.name);

  constructor(private readonly sqsPublisher: SqsPublisherService) {}

  /** Publishes committed business events to SQS. */
  @OnEvent(BUSINESS_EVENT_TOPIC, {
    suppressErrors: false,
  })
  async handleBusinessEvent(event: BusinessEvent): Promise<void> {
    await this.sqsPublisher.publish(event);

    this.logger.log(`Business event delivered to SQS: ${event.id}`);
  }
}
