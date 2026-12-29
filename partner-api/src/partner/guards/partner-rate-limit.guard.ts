import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  UnauthorizedException,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../redis/redis.service.js';
import { hashApiKey } from '../utils/api-key.util.js';
import type { PartnerRequest } from '../interfaces/partner-request.interface.js';

@Injectable()
export class PartnerRateLimitGuard implements CanActivate {
  private readonly logger = new Logger(PartnerRateLimitGuard.name);

  constructor(
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
  ) {}

  /** Enforces a request limit for each authenticated partner API key. */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PartnerRequest>();

    const apiKey = request.headers['x-api-key'];

    if (!request.partner || typeof apiKey !== 'string') {
      throw new UnauthorizedException('Partner authentication required');
    }

    const limit = this.configService.getOrThrow<number>(
      'PARTNER_RATE_LIMIT_MAX',
    );

    const windowSeconds = this.configService.getOrThrow<number>(
      'PARTNER_RATE_LIMIT_WINDOW_SECONDS',
    );

    const environment =
      this.configService.get<string>('NODE_ENV') ?? 'development';

    const key = `partnerhub:${environment}:rate-limit:partner:${hashApiKey(apiKey)}`;

    let count: number;

    try {
      count = await this.redisService.incrementWithExpiry(key, windowSeconds);
    } catch {
      this.logger.error('Unable to enforce partner rate limit');

      throw new ServiceUnavailableException(
        'Partner API temporarily unavailable',
      );
    }

    if (count > limit) {
      throw new HttpException(
        'Partner API rate limit exceeded',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
