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
import { Loan } from '../../loan/entities/loan.entity.js';
import { Emi } from './emi.entity.js';
import { Collection } from './collection.entity.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';

export enum PaymentStatus {
  PENDING = 'Pending',
  SUCCESS = 'Success',
  FAILED = 'Failed',
}

export { PaymentMethod };

/** Represents a borrower repayment against a loan. */
@Entity('payments')
@Index('UQ_payments_transaction_reference', ['transactionReference'], {
  unique: true,
})
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'loan_id', type: 'uuid' })
  loanId!: string;

  @ManyToOne(() => Loan, { nullable: false })
  @JoinColumn({ name: 'loan_id' })
  loan!: Relation<Loan>;

  @Column({
    name: 'emi_id',
    type: 'uuid',
    nullable: true,
  })
  emiId!: string | null;

  @ManyToOne(() => Emi, { nullable: true })
  @JoinColumn({ name: 'emi_id' })
  emi!: Relation<Emi> | null;

  @Column({
    name: 'collection_id',
    type: 'uuid',
    nullable: true,
  })
  collectionId!: string | null;

  @ManyToOne(() => Collection, { nullable: true })
  @JoinColumn({ name: 'collection_id' })
  collection!: Relation<Collection> | null;

  /** Payment amount in paise. */
  @Column({
    type: 'bigint',
    transformer: {
      to: (value: number) => value,
      from: (value: string) => {
        const amount = Number(value);

        if (!Number.isSafeInteger(amount)) {
          throw new Error('Payment amount exceeds safe integer range.');
        }

        return amount;
      },
    },
  })
  amount!: number;

  @Column({
    name: 'payment_method',
    type: 'enum',
    enum: PaymentMethod,
  })
  paymentMethod!: PaymentMethod;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  status!: PaymentStatus;

  @Column({
    name: 'transaction_reference',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  transactionReference!: string | null;

  @Column({
    name: 'failure_reason',
    type: 'text',
    nullable: true,
  })
  failureReason!: string | null;

  @Column({
    name: 'paid_at',
    type: 'timestamptz',
    nullable: true,
  })
  paidAt!: Date | null;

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
