import { Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';

@Injectable()
export class PartnerRequestCountService {
  constructor(private readonly redisService: RedisService) {}

  /** Increments the total request count for a partner. */
  async increment(partnerId: string): Promise<number> {
    return this.redisService.increment(this.getCounterKey(partnerId));
  }

  /** Returns the total recorded request count for a partner. */
  async getCount(partnerId: string): Promise<number> {
    const count = await this.redisService.get(this.getCounterKey(partnerId));

    return Number(count ?? 0);
  }

  /** Generates a unique Redis counter key for a partner. */
  private getCounterKey(partnerId: string): string {
    return `partner:requests:${partnerId}`;
  }
}
