import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { PartnerRequestCountService } from '../partner-request-count.service.js';
import type { PartnerRequest } from '../interfaces/partner-request.interface.js';

@Injectable()
export class PartnerRequestCountInterceptor implements NestInterceptor {
  private readonly logger = new Logger(PartnerRequestCountInterceptor.name);

  constructor(
    private readonly requestCountService: PartnerRequestCountService,
  ) {}

  /** Tracks API requests made by authenticated partners. */
  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest<PartnerRequest>();

    if (request.partner) {
      try {
        const count = await this.requestCountService.increment(
          request.partner.id,
        );

        this.logger.log(
          `Partner: ${request.partner.id} | ` +
            `Request count: ${count} | ` +
            `Correlation ID: ${request.correlationId}`,
        );
      } catch {
        this.logger.warn(
          `Failed to increment partner request count. ` +
            `Correlation ID: ${request.correlationId}`,
        );
      }
    }

    return next.handle();
  }
}
