import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity.js';
import type { CreateAuditLogInput } from './interfaces/create-audit-log.interface.js';

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepository: Repository<AuditLog>,
  ) {}

  /** Persists an audit record using an optional transaction manager. */
  async createLog(
    input: CreateAuditLogInput,
    manager?: EntityManager,
  ): Promise<AuditLog> {
    const repository = manager
      ? manager.getRepository(AuditLog)
      : this.auditRepository;

    const auditLog = repository.create(input);

    return repository.save(auditLog);
  }
}
