import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { PartnerNotificationService } from './partner-notification.service.js';

@Module({
  imports: [HttpModule, ConfigModule],
  providers: [PartnerNotificationService],
  exports: [PartnerNotificationService],
})
export class PartnerNotificationModule {}
