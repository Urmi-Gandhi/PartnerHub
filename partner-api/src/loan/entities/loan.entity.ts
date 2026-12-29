import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Partner } from '../../partner/entities/partner.entity.js';
import type { LoanStatus } from '../interfaces/loan.interface.js';
import { panEncryptionTransformer } from '../../common/transformers/pan-encryption.transformer.js';

/** Represents a loan submitted by a partner organization. */
@Entity('loans')
@Index('IDX_loans_partner_created_at', ['partnerId', 'createdAt'])
@Index('UQ_loans_partner_loan_ref', ['partnerId', 'partnerLoanRef'], {
  unique: true,
})
export class Loan {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @ManyToOne(() => Partner, { nullable: false })
  @JoinColumn({ name: 'partner_id' })
  partner!: Relation<Partner>;

  @Column({
    name: 'borrower_name',
    type: 'varchar',
    length: 255,
  })
  borrowerName!: string;

  @Column({
    name: 'partner_loan_ref',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  partnerLoanRef: string | null;

  /** Borrower PAN encrypted at rest using AES-256-GCM. */
  @Column({
    name: 'borrower_pan',
    type: 'text',
    nullable: true,
    transformer: panEncryptionTransformer,
  })
  borrowerPan: string | null;

  /** Loan amount in paise. */
  @Column({
    type: 'bigint',
    transformer: {
      to: (value: number) => value,
      from: (value: string) => {
        const amount = Number(value);

        if (!Number.isSafeInteger(amount)) {
          throw new Error('Loan amount exceeds safe integer range.');
        }

        return amount;
      },
    },
  })
  amount!: number;

  /** Annual interest rate in percentage. */
  @Column({
    name: 'interest_rate',
    type: 'numeric',
    precision: 5,
    scale: 2,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  interestRate!: number;

  /** Loan tenure in months. */
  @Column({ type: 'integer' })
  tenure!: number;

  @Column({
    type: 'enum',
    enum: [
      'BOOKED',
      'DISBURSEMENT_PENDING',
      'DISBURSED',
      'DISBURSE_FAILED',
      'COMPLETED',
    ],
    default: 'BOOKED',
  })
  status!: LoanStatus;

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
