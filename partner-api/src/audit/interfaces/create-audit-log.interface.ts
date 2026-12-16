import type { AuditActorType } from '../entities/audit-log.entity.js';

export interface CreateAuditLogInput {
  action: string;
  entityType: string;
  entityId: string;
  actorType: AuditActorType;
  actorId: string | null;
  previousData: Record<string, unknown> | null;
  newData: Record<string, unknown> | null;
  correlationId: string | null;
}
