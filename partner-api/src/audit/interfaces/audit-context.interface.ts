import type { AuditActorType } from '../entities/audit-log.entity.js';

export interface AuditContext {
  action: string;
  entityType: string;
  actorType: AuditActorType;
  actorId: string | null;
  correlationId: string | null;
}
