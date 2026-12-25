import { MigrationInterface, QueryRunner } from "typeorm";

export class AddReconciliationResolution1798194692587 implements MigrationInterface {
    name = 'AddReconciliationResolution1798194692587'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."reconciliation_records_review_status_enum" AS ENUM('Pending', 'Resolved')`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" ADD "review_status" "public"."reconciliation_records_review_status_enum" NOT NULL DEFAULT 'Pending'`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" ADD "resolution_note" text`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" ADD "resolved_by" uuid`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" ADD "resolved_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`CREATE INDEX "IDX_reconciliation_batch_review" ON "reconciliation_records"  ("batch_id", "review_status") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_reconciliation_batch_review"`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" DROP COLUMN "resolved_at"`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" DROP COLUMN "resolved_by"`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" DROP COLUMN "resolution_note"`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" DROP COLUMN "review_status"`);
        await queryRunner.query(`DROP TYPE "public"."reconciliation_records_review_status_enum"`);
    }

}
