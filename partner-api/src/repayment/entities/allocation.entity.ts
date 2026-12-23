import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Unique,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Payment } from './payment.entity.js';
import { LenderType } from '../../loan/entities/lender-share.entity.js';

export enum AllocationComponent {
  PENALTY = 'Penalty',
  INTEREST = 'Interest',
  PRINCIPAL = 'Principal',
}

/** Represents a payment amount allocated to a lender and component. */
@Entity('allocations')
@Unique(['paymentId', 'component', 'lenderType'])
@Index('IDX_allocations_created_at', ['createdAt'])
export class Allocation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'payment_id', type: 'uuid' })
  paymentId!: string;

  @ManyToOne(() => Payment, { nullable: false })
  @JoinColumn({ name: 'payment_id' })
  payment!: Relation<Payment>;

  @Column({
    type: 'enum',
    enum: AllocationComponent,
  })
  component!: AllocationComponent;

  @Column({
    name: 'lender_type',
    type: 'enum',
    enum: LenderType,
  })
  lenderType!: LenderType;

  /** Allocated amount in paise. */
  @Column({
    type: 'bigint',
    transformer: {
      to: (value: number) => value,
      from: (value: string) => {
        const amount = Number(value);

        if (!Number.isSafeInteger(amount)) {
          throw new Error('Allocation amount exceeds safe integer range.');
        }

        return amount;
      },
    },
  })
  amount!: number;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;
}
