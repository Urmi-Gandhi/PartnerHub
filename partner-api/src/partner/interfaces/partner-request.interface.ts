import type { Request } from 'express';

export interface PartnerRequest extends Request {
  partner: {
    id: string;
    name: string;
  };
}
