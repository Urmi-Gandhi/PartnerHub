import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum WebhookEventStatus {
  PENDING = 'Pending',
  PROCESSED = 'Processed',
  FAILED = 'Failed',
}

/** Tracks incoming webhook events and their processing status. */
@Entity('webhook_events')
export class WebhookEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    name: 'event_id',
    type: 'varchar',
    length: 255,
    unique: true,
  })
  eventId!: string;

  @Column({
    name: 'event_type',
    type: 'varchar',
    length: 100,
  })
  eventType!: string;

  /** Stores the original incoming webhook payload. */
  @Column({ type: 'jsonb' })
  payload!: Record<string, unknown>;

  @Column({
    type: 'enum',
    enum: WebhookEventStatus,
    default: WebhookEventStatus.PENDING,
  })
  status!: WebhookEventStatus;

  @Column({
    name: 'failure_reason',
    type: 'text',
    nullable: true,
  })
  failureReason!: string | null;

  @Column({
    name: 'processed_at',
    type: 'timestamptz',
    nullable: true,
  })
  processedAt!: Date | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
  })
  updatedAt!: Date;
}
