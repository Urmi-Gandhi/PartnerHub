import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SqsPublisherService } from './sqs/sqs-publisher.service.js';
import { BusinessEventListener } from './business-event.listener.js';

@Module({
  imports: [ConfigModule],

  providers: [SqsPublisherService, BusinessEventListener],

  exports: [SqsPublisherService],
})
export class EventsModule {}
