import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateSettlements1797940703100 implements MigrationInterface {
    name = 'CreateSettlements1797940703100'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."settlements_lender_type_enum" AS ENUM('Bank', 'NBFC')`);
        await queryRunner.query(`CREATE TABLE "settlements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "settlement_date" date NOT NULL, "lender_type" "public"."settlements_lender_type_enum" NOT NULL, "principal_amount" bigint NOT NULL DEFAULT '0', "interest_amount" bigint NOT NULL DEFAULT '0', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5f523ce152b84e818bff9467aab" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_settlements_date_lender" ON "settlements"  ("settlement_date", "lender_type") `);
        await queryRunner.query(`CREATE INDEX "IDX_allocations_created_at" ON "allocations"  ("created_at") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_allocations_created_at"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_settlements_date_lender"`);
        await queryRunner.query(`DROP TABLE "settlements"`);
        await queryRunner.query(`DROP TYPE "public"."settlements_lender_type_enum"`);
    }

}
