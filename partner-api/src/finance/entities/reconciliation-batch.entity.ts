import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ReconciliationBatchStatus } from '../reconciliation/reconciliation.enums.js';

/** Tracks the processing status of an uploaded bank statement. */
@Entity('reconciliation_batches')
export class ReconciliationBatch {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    name: 'file_name',
    type: 'varchar',
    length: 255,
  })
  fileName!: string;

  @Column({
    type: 'enum',
    enum: ReconciliationBatchStatus,
    default: ReconciliationBatchStatus.PENDING,
  })
  status!: ReconciliationBatchStatus;

  @Column({
    name: 'total_rows',
    type: 'integer',
    default: 0,
  })
  totalRows!: number;

  @Column({
    name: 'matched_rows',
    type: 'integer',
    default: 0,
  })
  matchedRows!: number;

  @Column({
    name: 'unmatched_rows',
    type: 'integer',
    default: 0,
  })
  unmatchedRows!: number;

  @Column({
    name: 'invalid_rows',
    type: 'integer',
    default: 0,
  })
  invalidRows!: number;

  @Column({
    name: 'failure_reason',
    type: 'text',
    nullable: true,
  })
  failureReason!: string | null;

  @Column({
    name: 'started_at',
    type: 'timestamptz',
    nullable: true,
  })
  startedAt!: Date | null;

  @Column({
    name: 'completed_at',
    type: 'timestamptz',
    nullable: true,
  })
  completedAt!: Date | null;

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
