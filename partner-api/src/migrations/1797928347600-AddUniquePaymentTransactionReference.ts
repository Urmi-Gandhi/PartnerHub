import { MigrationInterface, QueryRunner } from "typeorm";

export class AddUniquePaymentTransactionReference1797928347600 implements MigrationInterface {
    name = 'AddUniquePaymentTransactionReference1797928347600'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_payments_transaction_reference" ON "payments"  ("transaction_reference") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."UQ_payments_transaction_reference"`);
    }

}
