import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebhookEvent } from './entities/webhook-event.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([WebhookEvent])],
})
export class WebhookModule {}
