import { MigrationInterface, QueryRunner } from 'typeorm';

// Adds "video" to the allowed message types.
export class AllowVideoMessages1795700000000 implements MigrationInterface {
  name = 'AllowVideoMessages1795700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "messages" DROP CONSTRAINT "CHK_messages_type"`);
    await queryRunner.query(
      `ALTER TABLE "messages" ADD CONSTRAINT "CHK_messages_type" CHECK ("type" IN ('text', 'image', 'video', 'audio', 'file'))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Video messages would break the old rule, so they become plain files first.
    await queryRunner.query(`UPDATE "messages" SET "type" = 'file' WHERE "type" = 'video'`);
    await queryRunner.query(`ALTER TABLE "messages" DROP CONSTRAINT "CHK_messages_type"`);
    await queryRunner.query(
      `ALTER TABLE "messages" ADD CONSTRAINT "CHK_messages_type" CHECK ("type" IN ('text', 'image', 'audio', 'file'))`,
    );
  }
}
