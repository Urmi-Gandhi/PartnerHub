import type { CorrelatedRequest } from '../../common/interfaces/correlated-request.interface.js';

export interface AuthenticatedPartner {
  id: string;
  name: string;
}

export interface PartnerRequest extends CorrelatedRequest {
  partner: AuthenticatedPartner;
}
