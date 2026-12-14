import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPartnerApiKeyHash1797230728028 implements MigrationInterface {
    name = 'AddPartnerApiKeyHash1797230728028'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "partners" ADD "api_key_hash" character varying(64)`);
        await queryRunner.query(`ALTER TABLE "partners" ADD CONSTRAINT "UQ_ccb46280343dc66a36c44a8b7ec" UNIQUE ("api_key_hash")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "partners" DROP CONSTRAINT "UQ_ccb46280343dc66a36c44a8b7ec"`);
        await queryRunner.query(`ALTER TABLE "partners" DROP COLUMN "api_key_hash"`);
    }

}
