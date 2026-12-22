import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateIdempotencyKeys1797921769400 implements MigrationInterface {
    name = 'CreateIdempotencyKeys1797921769400'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "idempotency_keys" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "partner_id" uuid NOT NULL, "key" character varying(255) NOT NULL, "request_hash" character varying(64) NOT NULL, "loan_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_8ad20779ad0411107a56e53d0f6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_idempotency_partner_key" ON "idempotency_keys"  ("partner_id", "key") `);
        await queryRunner.query(`ALTER TABLE "idempotency_keys" ADD CONSTRAINT "FK_6efd4a1fd31300775f96fad7a5b" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "idempotency_keys" ADD CONSTRAINT "FK_912d2cb1624be7cebe61c1de09e" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "idempotency_keys" DROP CONSTRAINT "FK_912d2cb1624be7cebe61c1de09e"`);
        await queryRunner.query(`ALTER TABLE "idempotency_keys" DROP CONSTRAINT "FK_6efd4a1fd31300775f96fad7a5b"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_idempotency_partner_key"`);
        await queryRunner.query(`DROP TABLE "idempotency_keys"`);
    }

}
