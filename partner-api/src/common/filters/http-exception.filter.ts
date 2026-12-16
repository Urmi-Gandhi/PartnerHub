import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import type { CorrelatedRequest } from '../interfaces/correlated-request.interface.js';

interface ExceptionResponse {
  message?: string | string[];
}

/** Converts application exceptions into a consistent API error response. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<CorrelatedRequest>();

    const correlationId = request.correlationId ?? randomUUID();

    response.setHeader('x-correlation-id', correlationId);

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const errorCode = this.getErrorCode(status);
    const message = this.getErrorMessage(exception);

    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.path} failed. Correlation ID: ${correlationId}`,
      );
    }

    response.status(status).json({
      errorCode,
      message,
      correlationId,
    });
  }

  /** Maps HTTP status codes to application error codes. */
  private getErrorCode(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'VALIDATION_ERROR';

      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';

      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';

      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';

      case HttpStatus.CONFLICT:
        return 'CONFLICT';

      case HttpStatus.INTERNAL_SERVER_ERROR:
        return 'INTERNAL_SERVER_ERROR';

      default:
        return `HTTP_${status}`;
    }
  }

  /** Extracts safe error messages without exposing internal failures. */
  private getErrorMessage(exception: unknown): string | string[] {
    if (!(exception instanceof HttpException)) {
      return 'An unexpected error occurred';
    }

    if (exception.getStatus() >= 500) {
      return 'An unexpected error occurred';
    }

    const exceptionResponse = exception.getResponse();

    if (typeof exceptionResponse === 'string') {
      return exceptionResponse;
    }

    const { message } = exceptionResponse as ExceptionResponse;

    return message ?? exception.message;
  }
}
