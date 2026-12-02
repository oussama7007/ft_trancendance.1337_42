import { MigrationInterface, QueryRunner } from 'typeorm';

// A message can point to the house it asks about. If the house is deleted the message stays, without the house.
export class AddMessageListing1795900000000 implements MigrationInterface {
  name = 'AddMessageListing1795900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "messages" ADD "listing_id" integer`);
    await queryRunner.query(
      `ALTER TABLE "messages" ADD CONSTRAINT "FK_messages_listing_id" FOREIGN KEY ("listing_id") REFERENCES "listing"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "messages" DROP CONSTRAINT "FK_messages_listing_id"`);
    await queryRunner.query(`ALTER TABLE "messages" DROP COLUMN "listing_id"`);
  }
}
