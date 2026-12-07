import { MigrationInterface, QueryRunner } from 'typeorm';

const DEMO_OWNERS = [
  'hassan.owner@irent.local',
  'imane.owner@irent.local',
  'youssef.owner@irent.local',
  'salma.owner@irent.local',
];

const OWNERS = `SELECT "id" FROM "user" WHERE "email" = ANY($1)`;

export class RemoveSampleData1796400000000 implements MigrationInterface {
  name = 'RemoveSampleData1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "interest_requests" WHERE "ownerId" IN (${OWNERS}) OR "tenantId" IN (${OWNERS})`,
      [DEMO_OWNERS],
    );
    await queryRunner.query(
      `DELETE FROM "conversations" WHERE "participant_one_id" IN (${OWNERS}) OR "participant_two_id" IN (${OWNERS})`,
      [DEMO_OWNERS],
    );
    await queryRunner.query(
      `DELETE FROM "handshakes" WHERE "listing_id" IN (SELECT "id" FROM "listing" WHERE "ownerId" IN (${OWNERS}))`,
      [DEMO_OWNERS],
    );
    await queryRunner.query(`DELETE FROM "user" WHERE "email" = ANY($1)`, [DEMO_OWNERS]);
  }

  public async down(): Promise<void> {}
}
