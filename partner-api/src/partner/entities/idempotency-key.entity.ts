import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Partner } from './partner.entity.js';
import { Loan } from '../../loan/entities/loan.entity.js';

/** Stores partner request keys and their associated loan results. */
@Entity('idempotency_keys')
@Index('UQ_idempotency_partner_key', ['partnerId', 'key'], {
  unique: true,
})
export class IdempotencyKey {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @ManyToOne(() => Partner, { nullable: false })
  @JoinColumn({ name: 'partner_id' })
  partner!: Relation<Partner>;

  @Column({ type: 'varchar', length: 255 })
  key!: string;

  @Column({
    name: 'request_hash',
    type: 'varchar',
    length: 64,
  })
  requestHash!: string;

  @Column({
    name: 'loan_id',
    type: 'uuid',
    nullable: true,
  })
  loanId!: string | null;

  @ManyToOne(() => Loan, { nullable: true })
  @JoinColumn({ name: 'loan_id' })
  loan!: Relation<Loan> | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;
}
