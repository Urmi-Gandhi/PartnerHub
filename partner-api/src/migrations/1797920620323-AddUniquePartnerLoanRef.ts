import { MigrationInterface, QueryRunner } from "typeorm";

export class AddUniquePartnerLoanRef1797920620323 implements MigrationInterface {
    name = 'AddUniquePartnerLoanRef1797920620323'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_loans_partner_loan_ref" ON "loans"  ("partner_id", "partner_loan_ref") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."UQ_loans_partner_loan_ref"`);
    }

}
