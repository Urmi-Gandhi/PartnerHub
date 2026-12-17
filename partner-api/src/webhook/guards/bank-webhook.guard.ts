import { Injectable, UnauthorizedException } from '@nestjs/common';
import type {
  CanActivate,
  ExecutionContext,
  RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import { WebhookSignatureService } from '../webhook-signature.service.js';

@Injectable()
export class BankWebhookGuard implements CanActivate {
  constructor(private readonly signatureService: WebhookSignatureService) {}

  /** Rejects bank webhooks with missing or invalid signatures. */
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<RawBodyRequest<Request>>();

    const signature = request.headers['x-webhook-signature'];

    if (typeof signature !== 'string' || !request.rawBody) {
      throw new UnauthorizedException('Missing webhook signature or raw body');
    }

    const isValid = this.signatureService.verifyBankSignature(
      request.rawBody,
      signature,
    );

    if (!isValid) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    return true;
  }
}
