import { MigrationInterface, QueryRunner } from 'typeorm';

// 1. email_change_challenge and password_reset_token now point to a real user,
//    like totp_login_challenge: deleting a user deletes their codes.
// 2. SMS 2FA was replaced by TOTP (b975109), but its table and columns were
//    still created on every new database.
export class AuthForeignKeysAndDropSms1796500000000 implements MigrationInterface {
  name = 'AuthForeignKeysAndDropSms1796500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // A code of a user that no longer exists would make the foreign key fail.
    await queryRunner.query(`DELETE FROM "email_change_challenge" WHERE "userId" NOT IN (SELECT "id" FROM "user")`);
    await queryRunner.query(`DELETE FROM "password_reset_token" WHERE "userId" NOT IN (SELECT "id" FROM "user")`);
    await queryRunner.query(`ALTER TABLE "email_change_challenge" ADD CONSTRAINT "FK_email_change_challenge_user" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE "password_reset_token" ADD CONSTRAINT "FK_password_reset_token_user" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE`);

    await queryRunner.query(`DROP TABLE "login_challenge"`);
    await queryRunner.query(`ALTER TABLE "user" DROP CONSTRAINT "UQ_f2578043e491921209f5dadd080"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "phoneNumber", DROP COLUMN "phoneVerified", DROP COLUMN "sms2faEnabled"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Same table and columns as AddSmsTwoFactor1795174284761.
    await queryRunner.query(`ALTER TABLE "user" ADD "phoneNumber" character varying(20)`);
    await queryRunner.query(`ALTER TABLE "user" ADD CONSTRAINT "UQ_f2578043e491921209f5dadd080" UNIQUE ("phoneNumber")`);
    await queryRunner.query(`ALTER TABLE "user" ADD "phoneVerified" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "user" ADD "sms2faEnabled" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`CREATE TABLE "login_challenge" ("id" SERIAL NOT NULL, "tokenHash" character varying(64) NOT NULL, "userId" integer NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "UQ_a8473caca72f9b3d22cb920b03b" UNIQUE ("tokenHash"), CONSTRAINT "PK_179c2cb373394f4f74956209237" PRIMARY KEY ("id"))`);

    await queryRunner.query(`ALTER TABLE "password_reset_token" DROP CONSTRAINT "FK_password_reset_token_user"`);
    await queryRunner.query(`ALTER TABLE "email_change_challenge" DROP CONSTRAINT "FK_email_change_challenge_user"`);
  }
}
