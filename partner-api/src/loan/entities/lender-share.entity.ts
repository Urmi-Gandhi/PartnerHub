import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Unique,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Loan } from './loan.entity.js';

export enum LenderType {
  BANK = 'Bank',
  NBFC = 'NBFC',
}

/** Represents a lender's funding contribution towards a loan. */
@Entity('lender_shares')
@Unique(['loanId', 'lenderType'])
export class LenderShare {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'loan_id', type: 'uuid' })
  loanId!: string;

  @ManyToOne(() => Loan, { nullable: false })
  @JoinColumn({ name: 'loan_id' })
  loan!: Relation<Loan>;

  @Column({
    name: 'lender_type',
    type: 'enum',
    enum: LenderType,
  })
  lenderType!: LenderType;

  @Column({ type: 'integer' })
  percentage!: number;

  /** Lender contribution amount in paise. */
  @Column({
    type: 'bigint',
    transformer: {
      to: (value: number) => value,
      from: (value: string) => {
        const amount = Number(value);

        if (!Number.isSafeInteger(amount)) {
          throw new Error('Lender amount exceeds safe integer range.');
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
