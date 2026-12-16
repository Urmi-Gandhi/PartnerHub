import type { CorrelatedRequest } from '../../common/interfaces/correlated-request.interface.js';
import type { AuthenticatedPartner } from '../../partner/interfaces/partner-request.interface.js';
import type { JwtPayload } from '../../auth/interfaces/jwt-payload.interface.js';
import type { AuditContext } from './audit-context.interface.js';

export interface AuditRequest extends CorrelatedRequest {
  partner?: AuthenticatedPartner;
  user?: JwtPayload;
  auditContext?: AuditContext;
}
