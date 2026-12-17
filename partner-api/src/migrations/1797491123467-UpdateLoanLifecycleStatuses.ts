import type { MigrationInterface, QueryRunner } from 'typeorm';

export class UpdateLoanLifecycleStatuses1797491123467 implements MigrationInterface {
  name = 'UpdateLoanLifecycleStatuses1797491123467';

  /** Migrates existing loans to the new lifecycle statuses. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."loans_status_enum"
      RENAME TO "loans_status_enum_old"
    `);

    await queryRunner.query(`
      CREATE TYPE "public"."loans_status_enum" AS ENUM(
        'BOOKED',
        'DISBURSEMENT_PENDING',
        'DISBURSED',
        'DISBURSE_FAILED',
        'COMPLETED'
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "loans"
      ALTER COLUMN "status" DROP DEFAULT
    `);

    await queryRunner.query(`
      ALTER TABLE "loans"
      ALTER COLUMN "status"
      TYPE "public"."loans_status_enum"
      USING (
        CASE "status"::text
          WHEN 'Pending' THEN 'BOOKED'
          WHEN 'Disbursed' THEN 'DISBURSED'
          WHEN 'Failed' THEN 'DISBURSE_FAILED'
          WHEN 'Completed' THEN 'COMPLETED'
        END
      )::"public"."loans_status_enum"
    `);

    await queryRunner.query(`
      ALTER TABLE "loans"
      ALTER COLUMN "status" SET DEFAULT 'BOOKED'
    `);

    await queryRunner.query(`
      DROP TYPE "public"."loans_status_enum_old"
    `);
  }

  /** Restores the previous loan lifecycle statuses. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."loans_status_enum_old" AS ENUM(
        'Pending',
        'Disbursed',
        'Completed',
        'Failed'
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "loans"
      ALTER COLUMN "status" DROP DEFAULT
    `);

    await queryRunner.query(`
      ALTER TABLE "loans"
      ALTER COLUMN "status"
      TYPE "public"."loans_status_enum_old"
      USING (
        CASE "status"::text
          WHEN 'BOOKED' THEN 'Pending'
          WHEN 'DISBURSEMENT_PENDING' THEN 'Pending'
          WHEN 'DISBURSED' THEN 'Disbursed'
          WHEN 'DISBURSE_FAILED' THEN 'Failed'
          WHEN 'COMPLETED' THEN 'Completed'
        END
      )::"public"."loans_status_enum_old"
    `);

    await queryRunner.query(`
      ALTER TABLE "loans"
      ALTER COLUMN "status" SET DEFAULT 'Pending'
    `);

    await queryRunner.query(`
      DROP TYPE "public"."loans_status_enum"
    `);

    await queryRunner.query(`
      ALTER TYPE "public"."loans_status_enum_old"
      RENAME TO "loans_status_enum"
    `);
  }
}
