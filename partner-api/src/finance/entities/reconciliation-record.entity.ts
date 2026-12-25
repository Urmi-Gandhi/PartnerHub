import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { ReconciliationBatch } from './reconciliation-batch.entity.js';
import { Payment } from '../../repayment/entities/payment.entity.js';
import {
  ReconciliationRecordStatus,
  ReconciliationMismatchReason,
  ReconciliationReviewStatus,
} from '../reconciliation/reconciliation.enums.js';

/** Stores the reconciliation result of an individual statement row. */
@Index('IDX_reconciliation_batch_review', ['batchId', 'reviewStatus'])
@Entity('reconciliation_records')
@Index('UQ_reconciliation_batch_row', ['batchId', 'rowNumber'], {
  unique: true,
})
@Index('IDX_reconciliation_batch_utr', ['batchId', 'utr'])
@Index('IDX_reconciliation_status', ['status'])
export class ReconciliationRecord {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    name: 'batch_id',
    type: 'uuid',
  })
  batchId!: string;

  @ManyToOne(() => ReconciliationBatch, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'batch_id' })
  batch!: Relation<ReconciliationBatch>;

  @Column({
    name: 'row_number',
    type: 'integer',
  })
  rowNumber!: number;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  utr!: string | null;

  /** Bank statement amount converted into paise. */
  @Column({
    type: 'bigint',
    nullable: true,
    transformer: {
      to: (value: number | null) => value,
      from: (value: string | null) => {
        if (value === null) {
          return null;
        }

        const amount = Number(value);

        if (!Number.isSafeInteger(amount)) {
          throw new Error('Reconciliation amount exceeds safe integer range.');
        }

        return amount;
      },
    },
  })
  amount!: number | null;

  @Column({
    name: 'payment_id',
    type: 'uuid',
    nullable: true,
  })
  paymentId!: string | null;

  @ManyToOne(() => Payment, {
    nullable: true,
  })
  @JoinColumn({ name: 'payment_id' })
  payment!: Relation<Payment> | null;

  @Column({
    type: 'enum',
    enum: ReconciliationRecordStatus,
  })
  status!: ReconciliationRecordStatus;

  @Column({
    name: 'mismatch_reason',
    type: 'enum',
    enum: ReconciliationMismatchReason,
    nullable: true,
  })
  mismatchReason!: ReconciliationMismatchReason | null;

  @Column({
    name: 'raw_data',
    type: 'jsonb',
  })
  rawData!: Record<string, string>;

  @Column({
    name: 'review_status',
    type: 'enum',
    enum: ReconciliationReviewStatus,
    default: ReconciliationReviewStatus.PENDING,
  })
  reviewStatus!: ReconciliationReviewStatus;

  @Column({
    name: 'resolution_note',
    type: 'text',
    nullable: true,
  })
  resolutionNote!: string | null;

  @Column({
    name: 'resolved_by',
    type: 'uuid',
    nullable: true,
  })
  resolvedBy!: string | null;

  @Column({
    name: 'resolved_at',
    type: 'timestamptz',
    nullable: true,
  })
  resolvedAt!: Date | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;
}
