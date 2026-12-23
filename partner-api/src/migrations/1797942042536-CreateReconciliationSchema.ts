import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateReconciliationSchema1797942042536 implements MigrationInterface {
    name = 'CreateReconciliationSchema1797942042536'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."reconciliation_batches_status_enum" AS ENUM('Pending', 'Processing', 'Completed', 'Failed')`);
        await queryRunner.query(`CREATE TABLE "reconciliation_batches" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "file_name" character varying(255) NOT NULL, "status" "public"."reconciliation_batches_status_enum" NOT NULL DEFAULT 'Pending', "total_rows" integer NOT NULL DEFAULT '0', "matched_rows" integer NOT NULL DEFAULT '0', "unmatched_rows" integer NOT NULL DEFAULT '0', "invalid_rows" integer NOT NULL DEFAULT '0', "failure_reason" text, "started_at" TIMESTAMP WITH TIME ZONE, "completed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b7c949b63fca440dc81e41e31af" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."reconciliation_records_status_enum" AS ENUM('Matched', 'Unmatched', 'Invalid')`);
        await queryRunner.query(`CREATE TYPE "public"."reconciliation_records_mismatch_reason_enum" AS ENUM('PaymentNotFound', 'AmountMismatch', 'PaymentNotSuccessful', 'DuplicateUtr', 'InvalidRow')`);
        await queryRunner.query(`CREATE TABLE "reconciliation_records" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "batch_id" uuid NOT NULL, "row_number" integer NOT NULL, "utr" character varying(255), "amount" bigint, "payment_id" uuid, "status" "public"."reconciliation_records_status_enum" NOT NULL, "mismatch_reason" "public"."reconciliation_records_mismatch_reason_enum", "raw_data" jsonb NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a162c367890edb228157c87dc41" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_reconciliation_status" ON "reconciliation_records"  ("status") `);
        await queryRunner.query(`CREATE INDEX "IDX_reconciliation_batch_utr" ON "reconciliation_records"  ("batch_id", "utr") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_reconciliation_batch_row" ON "reconciliation_records"  ("batch_id", "row_number") `);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" ADD CONSTRAINT "FK_136fbf453c745b7a060b1880a19" FOREIGN KEY ("batch_id") REFERENCES "reconciliation_batches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" ADD CONSTRAINT "FK_9b92853931ca17a70110c1b1ae7" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "reconciliation_records" DROP CONSTRAINT "FK_9b92853931ca17a70110c1b1ae7"`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" DROP CONSTRAINT "FK_136fbf453c745b7a060b1880a19"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_reconciliation_batch_row"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_reconciliation_batch_utr"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_reconciliation_status"`);
        await queryRunner.query(`DROP TABLE "reconciliation_records"`);
        await queryRunner.query(`DROP TYPE "public"."reconciliation_records_mismatch_reason_enum"`);
        await queryRunner.query(`DROP TYPE "public"."reconciliation_records_status_enum"`);
        await queryRunner.query(`DROP TABLE "reconciliation_batches"`);
        await queryRunner.query(`DROP TYPE "public"."reconciliation_batches_status_enum"`);
    }

}
