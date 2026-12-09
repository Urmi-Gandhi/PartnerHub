import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1796719845686 implements MigrationInterface {
    name = 'InitialSchema1796719845686'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "partners" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(255) NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_998645b20820e4ab99aeae03b41" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."loans_status_enum" AS ENUM('Pending', 'Disbursed', 'Completed', 'Failed')`);
        await queryRunner.query(`CREATE TABLE "loans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "partner_id" uuid NOT NULL, "borrower_name" character varying(255) NOT NULL, "amount" bigint NOT NULL, "interest_rate" numeric(5,2) NOT NULL, "tenure" integer NOT NULL, "status" "public"."loans_status_enum" NOT NULL DEFAULT 'Pending', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5c6942c1e13e4de135c5203ee61" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_loans_partner_created_at" ON "loans"  ("partner_id", "created_at") `);
        await queryRunner.query(`CREATE TYPE "public"."lender_shares_lender_type_enum" AS ENUM('Bank', 'NBFC')`);
        await queryRunner.query(`CREATE TABLE "lender_shares" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "loan_id" uuid NOT NULL, "lender_type" "public"."lender_shares_lender_type_enum" NOT NULL, "percentage" integer NOT NULL, "amount" bigint NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_ce106e06d12ddde9eae218df35e" UNIQUE ("loan_id", "lender_type"), CONSTRAINT "PK_69ee3b780a1b4e5808b78fc6063" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."disbursements_status_enum" AS ENUM('Pending', 'Success', 'Failed')`);
        await queryRunner.query(`CREATE TABLE "disbursements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "loan_id" uuid NOT NULL, "amount" bigint NOT NULL, "status" "public"."disbursements_status_enum" NOT NULL DEFAULT 'Pending', "utr" character varying(100), "failure_reason" text, "disbursed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_2f9ea0e5b8382113aaa3e51cdfa" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."payments_payment_method_enum" AS ENUM('UPI', 'AutoNEFT')`);
        await queryRunner.query(`CREATE TYPE "public"."payments_status_enum" AS ENUM('Pending', 'Success', 'Failed')`);
        await queryRunner.query(`CREATE TABLE "payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "loan_id" uuid NOT NULL, "amount" bigint NOT NULL, "payment_method" "public"."payments_payment_method_enum" NOT NULL, "status" "public"."payments_status_enum" NOT NULL DEFAULT 'Pending', "transaction_reference" character varying(255), "failure_reason" text, "paid_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."allocations_component_enum" AS ENUM('Penalty', 'Interest', 'Principal')`);
        await queryRunner.query(`CREATE TYPE "public"."allocations_lender_type_enum" AS ENUM('Bank', 'NBFC')`);
        await queryRunner.query(`CREATE TABLE "allocations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "payment_id" uuid NOT NULL, "component" "public"."allocations_component_enum" NOT NULL, "lender_type" "public"."allocations_lender_type_enum" NOT NULL, "amount" bigint NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_d5e8a5134c50465c1cd0f264d29" UNIQUE ("payment_id", "component", "lender_type"), CONSTRAINT "PK_ca63099fc248466264af0fa6f1f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."webhook_events_status_enum" AS ENUM('Pending', 'Processed', 'Failed')`);
        await queryRunner.query(`CREATE TABLE "webhook_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "event_id" character varying(255) NOT NULL, "event_type" character varying(100) NOT NULL, "payload" jsonb NOT NULL, "status" "public"."webhook_events_status_enum" NOT NULL DEFAULT 'Pending', "failure_reason" text, "processed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_eca7d9af1d5bb2184a201ed250d" UNIQUE ("event_id"), CONSTRAINT "PK_4cba37e6a0acb5e1fc49c34ebfd" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."audit_logs_actor_type_enum" AS ENUM('Partner', 'System', 'User')`);
        await queryRunner.query(`CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "action" character varying(100) NOT NULL, "entity_type" character varying(100) NOT NULL, "entity_id" uuid NOT NULL, "actor_type" "public"."audit_logs_actor_type_enum" NOT NULL, "actor_id" character varying(255), "previous_data" jsonb, "new_data" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "loans" ADD CONSTRAINT "FK_8c1929312785019ceb35c21e894" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "lender_shares" ADD CONSTRAINT "FK_cba7485120c449d8b4bfbc43951" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "disbursements" ADD CONSTRAINT "FK_21300446ebc96c0be3826afb3fc" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payments" ADD CONSTRAINT "FK_a150bed3d0ff42298b5044c4021" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "allocations" ADD CONSTRAINT "FK_467fd0cf5fb8baf11fe5b8dabae" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "allocations" DROP CONSTRAINT "FK_467fd0cf5fb8baf11fe5b8dabae"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP CONSTRAINT "FK_a150bed3d0ff42298b5044c4021"`);
        await queryRunner.query(`ALTER TABLE "disbursements" DROP CONSTRAINT "FK_21300446ebc96c0be3826afb3fc"`);
        await queryRunner.query(`ALTER TABLE "lender_shares" DROP CONSTRAINT "FK_cba7485120c449d8b4bfbc43951"`);
        await queryRunner.query(`ALTER TABLE "loans" DROP CONSTRAINT "FK_8c1929312785019ceb35c21e894"`);
        await queryRunner.query(`DROP TABLE "audit_logs"`);
        await queryRunner.query(`DROP TYPE "public"."audit_logs_actor_type_enum"`);
        await queryRunner.query(`DROP TABLE "webhook_events"`);
        await queryRunner.query(`DROP TYPE "public"."webhook_events_status_enum"`);
        await queryRunner.query(`DROP TABLE "allocations"`);
        await queryRunner.query(`DROP TYPE "public"."allocations_lender_type_enum"`);
        await queryRunner.query(`DROP TYPE "public"."allocations_component_enum"`);
        await queryRunner.query(`DROP TABLE "payments"`);
        await queryRunner.query(`DROP TYPE "public"."payments_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."payments_payment_method_enum"`);
        await queryRunner.query(`DROP TABLE "disbursements"`);
        await queryRunner.query(`DROP TYPE "public"."disbursements_status_enum"`);
        await queryRunner.query(`DROP TABLE "lender_shares"`);
        await queryRunner.query(`DROP TYPE "public"."lender_shares_lender_type_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_loans_partner_created_at"`);
        await queryRunner.query(`DROP TABLE "loans"`);
        await queryRunner.query(`DROP TYPE "public"."loans_status_enum"`);
        await queryRunner.query(`DROP TABLE "partners"`);
    }

}
