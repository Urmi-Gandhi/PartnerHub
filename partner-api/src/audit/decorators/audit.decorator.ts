import { SetMetadata } from '@nestjs/common';
import type { AuditMetadata } from '../interfaces/audit-metadata.interface.js';

export const AUDIT_KEY = 'audit';

/** Marks a controller method as an auditable business operation. */
export const Audit = (action: string, entityType: string) =>
  SetMetadata(AUDIT_KEY, {
    action,
    entityType,
  } satisfies AuditMetadata);
