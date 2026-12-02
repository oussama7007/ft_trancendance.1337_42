import { MigrationInterface, QueryRunner } from 'typeorm';

// Interest requests can now be sent from a roommate post as well as from a listing.
// Existing rows were all sent from listings, so they keep the LISTING kind.
export class AddInterestRequestKind1795800000000 implements MigrationInterface {
  name = 'AddInterestRequestKind1795800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."interest_requests_kind_enum" AS ENUM('LISTING', 'ROOMMATE')`,
    );
    await queryRunner.query(
      `ALTER TABLE "interest_requests" ADD "kind" "public"."interest_requests_kind_enum" NOT NULL DEFAULT 'LISTING'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "interest_requests" DROP COLUMN "kind"`);
    await queryRunner.query(`DROP TYPE "public"."interest_requests_kind_enum"`);
  }
}
