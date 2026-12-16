import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

export enum AuditActorType {
  PARTNER = 'Partner',
  SYSTEM = 'System',
  USER = 'User',
}

/** Records significant application actions for audit and traceability. */
@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    type: 'varchar',
    length: 100,
  })
  action!: string;

  @Column({
    name: 'entity_type',
    type: 'varchar',
    length: 100,
  })
  entityType!: string;

  @Column({
    name: 'entity_id',
    type: 'uuid',
  })
  entityId!: string;

  @Column({
    name: 'actor_type',
    type: 'enum',
    enum: AuditActorType,
  })
  actorType!: AuditActorType;

  @Column({
    name: 'actor_id',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  actorId!: string | null;

  /** Relevant entity data before the action. */
  @Column({
    name: 'previous_data',
    type: 'jsonb',
    nullable: true,
  })
  previousData!: Record<string, unknown> | null;

  /** Relevant entity data after the action. */
  @Column({
    name: 'new_data',
    type: 'jsonb',
    nullable: true,
  })
  newData!: Record<string, unknown> | null;

  @Column({
    name: 'correlation_id',
    type: 'uuid',
    nullable: true,
  })
  correlationId: string | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;
}
