import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEmiAndCollectionSchema1797671900682 implements MigrationInterface {
    name = 'AddEmiAndCollectionSchema1797671900682'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."emis_status_enum" AS ENUM('Pending', 'PartiallyPaid', 'Paid')`);
        await queryRunner.query(`CREATE TABLE "emis" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "loan_id" uuid NOT NULL, "installment_number" integer NOT NULL, "due_date" date NOT NULL, "principal_due" bigint NOT NULL, "interest_due" bigint NOT NULL, "penalty_due" bigint NOT NULL DEFAULT '0', "outstanding_principal" bigint NOT NULL, "outstanding_interest" bigint NOT NULL, "outstanding_penalty" bigint NOT NULL DEFAULT '0', "status" "public"."emis_status_enum" NOT NULL DEFAULT 'Pending', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_6688f306a7a7940d1ada61b0663" UNIQUE ("loan_id", "installment_number"), CONSTRAINT "PK_d4c4229ca7017d74903c23cfc5d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."collections_payment_method_enum" AS ENUM('UPI', 'AutoNEFT')`);
        await queryRunner.query(`CREATE TYPE "public"."collections_status_enum" AS ENUM('Pending', 'PartiallyPaid', 'Completed', 'Failed')`);
        await queryRunner.query(`CREATE TABLE "collections" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "emi_id" uuid NOT NULL, "payment_method" "public"."collections_payment_method_enum" NOT NULL, "expected_amount" bigint NOT NULL, "received_amount" bigint NOT NULL DEFAULT '0', "reference" character varying(255) NOT NULL, "payment_link" text, "status" "public"."collections_status_enum" NOT NULL DEFAULT 'Pending', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_f2acf3e2a223189eddd4bccc914" UNIQUE ("reference"), CONSTRAINT "PK_21c00b1ebbd41ba1354242c5c4e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "partners" ADD "supports_upi" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "payments" ADD "emi_id" uuid`);
        await queryRunner.query(`ALTER TABLE "payments" ADD "collection_id" uuid`);
        await queryRunner.query(`ALTER TABLE "emis" ADD CONSTRAINT "FK_aa2df03344c3d65ad41d2343fdf" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "collections" ADD CONSTRAINT "FK_033f1b44204ebe4f701022a37b3" FOREIGN KEY ("emi_id") REFERENCES "emis"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_bbc0a76e71bafb68f8fa5b3ced7" FOREIGN KEY ("emi_id") REFERENCES "emis"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_5cdef75066fb92db54c6472562b" FOREIGN KEY ("collection_id") REFERENCES "collections"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_5cdef75066fb92db54c6472562b"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_bbc0a76e71bafb68f8fa5b3ced7"`);
        await queryRunner.query(`ALTER TABLE "collections" DROP CONSTRAINT "FK_033f1b44204ebe4f701022a37b3"`);
        await queryRunner.query(`ALTER TABLE "emis" DROP CONSTRAINT "FK_aa2df03344c3d65ad41d2343fdf"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP COLUMN "collection_id"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP COLUMN "emi_id"`);
        await queryRunner.query(`ALTER TABLE "partners" DROP COLUMN "supports_upi"`);
        await queryRunner.query(`DROP TABLE "collections"`);
        await queryRunner.query(`DROP TYPE "public"."collections_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."collections_payment_method_enum"`);
        await queryRunner.query(`DROP TABLE "emis"`);
        await queryRunner.query(`DROP TYPE "public"."emis_status_enum"`);
    }

}
