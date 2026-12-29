import { MigrationInterface, QueryRunner } from 'typeorm';
import { encryptPan, decryptPan } from '../common/utils/pan-encryption.util.js';
export class EncryptBorrowerPan1798471866047 implements MigrationInterface {
  /** Expands the PAN column and encrypts existing records. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
    ALTER TABLE "loans"
    ALTER COLUMN "borrower_pan" TYPE text
  `);

    const loans = (await queryRunner.query(`
    SELECT id, borrower_pan
    FROM loans
    WHERE borrower_pan IS NOT NULL
  `)) as { id: string; borrower_pan: string }[];

    for (const loan of loans) {
      const encryptedPan = encryptPan(loan.borrower_pan);

      await queryRunner.query(
        `UPDATE loans SET borrower_pan = $1 WHERE id = $2`,
        [encryptedPan, loan.id],
      );
    }
  }

  /** Restores plaintext PAN when reverting the migration. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const loans = (await queryRunner.query(`
    SELECT id, borrower_pan
    FROM loans
    WHERE borrower_pan IS NOT NULL
  `)) as { id: string; borrower_pan: string }[];

    for (const loan of loans) {
      const decryptedPan = decryptPan(loan.borrower_pan);

      await queryRunner.query(
        `UPDATE loans SET borrower_pan = $1 WHERE id = $2`,
        [decryptedPan, loan.id],
      );
    }

    await queryRunner.query(`
    ALTER TABLE "loans"
    ALTER COLUMN "borrower_pan" TYPE varchar(10)
  `);
  }
}
