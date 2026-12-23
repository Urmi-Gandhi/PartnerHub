import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { LenderType } from '../../loan/entities/lender-share.entity.js';

/** Represents daily principal and interest settlement totals for a lender. */
@Entity('settlements')
@Index('UQ_settlements_date_lender', ['settlementDate', 'lenderType'], {
  unique: true,
})
export class Settlement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    name: 'settlement_date',
    type: 'date',
  })
  settlementDate!: string;

  @Column({
    name: 'lender_type',
    type: 'enum',
    enum: LenderType,
  })
  lenderType!: LenderType;

  /** Total principal allocated in paise. */
  @Column({
    name: 'principal_amount',
    type: 'bigint',
    default: 0,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => {
        const amount = Number(value);

        if (!Number.isSafeInteger(amount)) {
          throw new Error('Settlement principal exceeds safe integer range.');
        }

        return amount;
      },
    },
  })
  principalAmount!: number;

  /** Total interest allocated in paise. */
  @Column({
    name: 'interest_amount',
    type: 'bigint',
    default: 0,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => {
        const amount = Number(value);

        if (!Number.isSafeInteger(amount)) {
          throw new Error('Settlement interest exceeds safe integer range.');
        }

        return amount;
      },
    },
  })
  interestAmount!: number;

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
