import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Partner } from '../entities/partner.entity.js';
import { hashApiKey } from '../utils/api-key.util.js';
import type { PartnerRequest } from '../interfaces/partner-request.interface.js';

@Injectable()
export class PartnerApiKeyGuard implements CanActivate {
  constructor(
    @InjectRepository(Partner)
    private readonly partnerRepository: Repository<Partner>,
  ) {}

  /** Authenticates a partner using the API key provided in the request. */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PartnerRequest>();

    const apiKey = request.headers['x-api-key'];

    if (typeof apiKey !== 'string' || !/^ph_[a-f0-9]{64}$/.test(apiKey)) {
      throw new UnauthorizedException('Invalid or missing API key');
    }

    const apiKeyHash = hashApiKey(apiKey);

    const partner = await this.partnerRepository.findOne({
      where: {
        apiKeyHash,
        isActive: true,
      },
    });

    if (!partner) {
      throw new UnauthorizedException('Invalid or missing API key');
    }

    request.partner = {
      id: partner.id,
      name: partner.name,
    };

    return true;
  }
}
