import { MigrationInterface, QueryRunner } from 'typeorm';

export class FixSeedListingImages1796100000000 implements MigrationInterface {
  name = 'FixSeedListingImages1796100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "listing" SET "images" = trim(both '{}' from "images") WHERE "images" LIKE '{%}'`,
    );
  }

  public async down(): Promise<void> {}
}
