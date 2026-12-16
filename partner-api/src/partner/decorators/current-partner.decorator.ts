import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type {
  AuthenticatedPartner,
  PartnerRequest,
} from '../interfaces/partner-request.interface.js';

/** Extracts the authenticated partner or a specific partner property. */
export const CurrentPartner = createParamDecorator(
  (data: keyof AuthenticatedPartner | undefined, context: ExecutionContext) => {
    const request = context.switchToHttp().getRequest<PartnerRequest>();

    const partner = request.partner;

    if (!partner) {
      throw new UnauthorizedException('Partner authentication required');
    }

    return data ? partner[data] : partner;
  },
);
