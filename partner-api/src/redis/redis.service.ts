import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;

  constructor(private readonly configService: ConfigService) {
    this.client = new Redis({
      host: this.configService.getOrThrow<string>('REDIS_HOST'),
      port: this.configService.getOrThrow<number>('REDIS_PORT'),
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 5000,
    });

    this.client.on('error', () => {
      this.logger.warn('Redis connection error');
    });
  }

  /** Establishes the Redis connection during application startup. */
  async onModuleInit(): Promise<void> {
    try {
      await this.client.connect();
      this.logger.log('Connected to Redis');
    } catch {
      this.logger.warn('Redis is currently unavailable');
    }
  }

  /** Closes the Redis connection during application shutdown. */
  onModuleDestroy(): void {
    this.client.disconnect();
  }

  /** Atomically increments a Redis counter. */
  async increment(key: string): Promise<number> {
    return this.client.incr(key);
  }

  /** Atomically increments a counter with a fixed expiry window. */
  async incrementWithExpiry(key: string, ttlSeconds: number): Promise<number> {
    const script = `
    local count = redis.call('INCR', KEYS[1])

    if count == 1 then
      redis.call('EXPIRE', KEYS[1], ARGV[1])
    end

    return count
  `;

    const result = await this.client.eval(script, 1, key, ttlSeconds);

    return Number(result);
  }

  /** Retrieves a Redis value by its key. */
  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }
}
