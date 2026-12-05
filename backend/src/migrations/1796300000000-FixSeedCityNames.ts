import { MigrationInterface, QueryRunner } from 'typeorm';

export class FixSeedCityNames1796300000000 implements MigrationInterface {
  name = 'FixSeedCityNames1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "listing" SET "cityAr" = 'الرباط' WHERE "cityAr" = 'الرباط حي'`,
    );
    await queryRunner.query(
      `UPDATE "listing" SET "cityFr" = 'Tangier' WHERE "cityFr" = 'Tanger'`,
    );
    await queryRunner.query(
      `UPDATE "listing" SET "cityFr" = 'Fez', "cityEn" = 'Fez' WHERE "cityEn" = 'Fes'`,
    );
    await queryRunner.query(
      `UPDATE "listing" SET "cityFr" = 'Meknes' WHERE "cityFr" = 'Meknès'`,
    );
  }

  public async down(): Promise<void> {}
}
