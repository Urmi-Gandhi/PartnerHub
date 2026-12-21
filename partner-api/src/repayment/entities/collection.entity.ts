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
import { Emi } from './emi.entity.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { moneyTransformer } from '../../common/transformers/money.transformer.js';

export enum CollectionStatus {
  PENDING = 'Pending',
  PARTIALLY_PAID = 'PartiallyPaid',
  COMPLETED = 'Completed',
  FAILED = 'Failed',
}

/** Represents a request or expectation for an EMI payment. */
@Entity('collections')
export class Collection {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'emi_id', type: 'uuid' })
  emiId!: string;

  @ManyToOne(() => Emi, { nullable: false })
  @JoinColumn({ name: 'emi_id' })
  emi!: Relation<Emi>;

  @Column({
    name: 'payment_method',
    type: 'enum',
    enum: PaymentMethod,
  })
  paymentMethod!: PaymentMethod;

  @Column({
    name: 'expected_amount',
    type: 'bigint',
    transformer: moneyTransformer,
  })
  expectedAmount!: number;

  @Column({
    name: 'received_amount',
    type: 'bigint',
    default: 0,
    transformer: moneyTransformer,
  })
  receivedAmount!: number;

  @Column({
    type: 'varchar',
    length: 255,
    unique: true,
  })
  reference!: string;

  @Column({
    name: 'payment_link',
    type: 'text',
    nullable: true,
  })
  paymentLink!: string | null;

  @Column({
    type: 'enum',
    enum: CollectionStatus,
    default: CollectionStatus.PENDING,
  })
  status!: CollectionStatus;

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
