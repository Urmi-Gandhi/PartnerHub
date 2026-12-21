import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Loan } from '../../loan/entities/loan.entity.js';
import { moneyTransformer } from '../../common/transformers/money.transformer.js';

export enum EmiStatus {
  PENDING = 'Pending',
  PARTIALLY_PAID = 'PartiallyPaid',
  PAID = 'Paid',
}

/** Represents a scheduled monthly loan repayment. */
@Entity('emis')
@Unique(['loanId', 'installmentNumber'])
export class Emi {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'loan_id', type: 'uuid' })
  loanId!: string;

  @ManyToOne(() => Loan, { nullable: false })
  @JoinColumn({ name: 'loan_id' })
  loan!: Relation<Loan>;

  @Column({
    name: 'installment_number',
    type: 'integer',
  })
  installmentNumber!: number;

  @Column({
    name: 'due_date',
    type: 'date',
  })
  dueDate!: string;

  @Column({
    name: 'principal_due',
    type: 'bigint',
    transformer: moneyTransformer,
  })
  principalDue!: number;

  @Column({
    name: 'interest_due',
    type: 'bigint',
    transformer: moneyTransformer,
  })
  interestDue!: number;

  @Column({
    name: 'penalty_due',
    type: 'bigint',
    default: 0,
    transformer: moneyTransformer,
  })
  penaltyDue!: number;

  @Column({
    name: 'outstanding_principal',
    type: 'bigint',
    transformer: moneyTransformer,
  })
  outstandingPrincipal!: number;

  @Column({
    name: 'outstanding_interest',
    type: 'bigint',
    transformer: moneyTransformer,
  })
  outstandingInterest!: number;

  @Column({
    name: 'outstanding_penalty',
    type: 'bigint',
    default: 0,
    transformer: moneyTransformer,
  })
  outstandingPenalty!: number;

  @Column({
    type: 'enum',
    enum: EmiStatus,
    default: EmiStatus.PENDING,
  })
  status!: EmiStatus;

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
