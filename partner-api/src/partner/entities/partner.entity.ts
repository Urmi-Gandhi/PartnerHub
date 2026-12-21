import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Represents a partner organization that submits loans. */
@Entity('partners')
export class Partner {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({
    name: 'is_active',
    type: 'boolean',
    default: true,
  })
  isActive!: boolean;

  /** Determines whether the partner supports UPI collections. */
  @Column({
    name: 'supports_upi',
    type: 'boolean',
    default: true,
  })
  supportsUpi!: boolean;

  @Column({
    name: 'api_key_hash',
    type: 'varchar',
    length: 64,
    nullable: true,
    unique: true,
    select: false,
  })
  apiKeyHash: string | null;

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
