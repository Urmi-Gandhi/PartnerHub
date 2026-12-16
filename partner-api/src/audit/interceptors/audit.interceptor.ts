import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { AuditActorType } from '../entities/audit-log.entity.js';
import { AUDIT_KEY } from '../decorators/audit.decorator.js';
import type { AuditMetadata } from '../interfaces/audit-metadata.interface.js';
import type { AuditRequest } from '../interfaces/audit-request.interface.js';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  /** Prepares audit context for business operations. */
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const metadata = this.reflector.get<AuditMetadata>(
      AUDIT_KEY,
      context.getHandler(),
    );

    if (!metadata) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<AuditRequest>();

    const actorType = request.partner
      ? AuditActorType.PARTNER
      : request.user
        ? AuditActorType.USER
        : AuditActorType.SYSTEM;

    request.auditContext = {
      action: metadata.action,
      entityType: metadata.entityType,
      actorType,
      actorId: request.partner?.id ?? request.user?.sub ?? null,
      correlationId: request.correlationId ?? null,
    };

    return next.handle();
  }
}
