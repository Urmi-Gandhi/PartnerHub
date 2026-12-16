import { Injectable, NestMiddleware } from '@nestjs/common';
import type { Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';
import type { CorrelatedRequest } from '../interfaces/correlated-request.interface.js';

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  /** Assigns a unique correlation ID to each incoming request. */
  use(
    request: CorrelatedRequest,
    response: Response,
    next: NextFunction,
  ): void {
    const correlationId = randomUUID();

    request.correlationId = correlationId;

    response.setHeader('x-correlation-id', correlationId);

    next();
  }
}
