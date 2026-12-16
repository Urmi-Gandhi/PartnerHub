import {
  createParamDecorator,
  ExecutionContext,
  InternalServerErrorException,
} from '@nestjs/common';
import type { AuditRequest } from '../interfaces/audit-request.interface.js';

/** Extracts the audit context prepared by the interceptor. */
export const CurrentAuditContext = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => {
    const request = context.switchToHttp().getRequest<AuditRequest>();

    if (!request.auditContext) {
      throw new InternalServerErrorException('Audit context is missing');
    }

    return request.auditContext;
  },
);
