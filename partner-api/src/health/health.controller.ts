import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  HealthCheck,
  HealthCheckService,
  HttpHealthIndicator,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: TypeOrmHealthIndicator,
    private readonly http: HttpHealthIndicator,
    private readonly configService: ConfigService,
  ) {}

  /** Checks database connectivity and Mock Bank availability. */
  @Get()
  @HealthCheck()
  check() {
    const bankBaseUrl = this.configService
      .getOrThrow<string>('BANK_BASE_URL')
      .replace(/\/+$/, '');

    return this.health.check([
      () =>
        this.database.pingCheck('database', {
          timeout: 2000,
        }),

      () =>
        this.http.pingCheck('mock-bank', `${bankBaseUrl}/health`, {
          timeout: 2000,
        }),
    ]);
  }
}
