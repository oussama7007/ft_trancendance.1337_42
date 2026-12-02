import { MigrationInterface, QueryRunner } from 'typeorm';

// Deleting a house clears listing_id on its messages: the index keeps that from scanning every message.
export class IndexMessageListing1796000000000 implements MigrationInterface {
  name = 'IndexMessageListing1796000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE INDEX "IDX_messages_listing_id" ON "messages" ("listing_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_messages_listing_id"`);
  }
}
