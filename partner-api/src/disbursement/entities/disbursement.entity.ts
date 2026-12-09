import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Loan } from '../../loan/entities/loan.entity.js';

export enum DisbursementStatus {
  PENDING = 'Pending',
  SUCCESS = 'Success',
  FAILED = 'Failed',
}

/** Tracks the transfer of loan funds to a borrower. */
@Entity('disbursements')
export class Disbursement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'loan_id', type: 'uuid' })
  loanId!: string;

  @ManyToOne(() => Loan, { nullable: false })
  @JoinColumn({ name: 'loan_id' })
  loan!: Relation<Loan>;

  /** Disbursement amount in paise. */
  @Column({
    type: 'bigint',
    transformer: {
      to: (value: number) => value,
      from: (value: string) => {
        const amount = Number(value);

        if (!Number.isSafeInteger(amount)) {
          throw new Error('Disbursement amount exceeds safe integer range.');
        }

        return amount;
      },
    },
  })
  amount!: number;

  @Column({
    type: 'enum',
    enum: DisbursementStatus,
    default: DisbursementStatus.PENDING,
  })
  status!: DisbursementStatus;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  utr!: string | null;

  @Column({
    name: 'failure_reason',
    type: 'text',
    nullable: true,
  })
  failureReason!: string | null;

  @Column({
    name: 'disbursed_at',
    type: 'timestamptz',
    nullable: true,
  })
  disbursedAt!: Date | null;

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
