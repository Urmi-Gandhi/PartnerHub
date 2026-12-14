import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPartnerLoanRefAndBorrowerPan1796799584971 implements MigrationInterface {
    name = 'AddPartnerLoanRefAndBorrowerPan1796799584971'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "loans" ADD "partner_loan_ref" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "loans" ADD "borrower_pan" character varying(10)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "loans" DROP COLUMN "borrower_pan"`);
        await queryRunner.query(`ALTER TABLE "loans" DROP COLUMN "partner_loan_ref"`);
    }

}
