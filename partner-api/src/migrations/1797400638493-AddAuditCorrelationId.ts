import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAuditCorrelationId1797400638493 implements MigrationInterface {
    name = 'AddAuditCorrelationId1797400638493'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "audit_logs" ADD "correlation_id" uuid`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "audit_logs" DROP COLUMN "correlation_id"`);
    }

}
