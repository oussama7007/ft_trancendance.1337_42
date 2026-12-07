import { MigrationInterface, QueryRunner } from 'typeorm';

// The chat tables kept the ids of the people, houses and chats they point to, but the database did not check them.
// These foreign keys make it check them: a chat, its messages and the requests go with a deleted account,
// and a request outlives its house (its listingId becomes NULL, and listingTitle still names the house).
// Rows that already point to nothing are cleaned first, so the migration also runs on older databases.
export class ChatForeignKeys1796400000000 implements MigrationInterface {
  name = 'ChatForeignKeys1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "conversations" c
       WHERE NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = c."participant_one_id")
          OR NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = c."participant_two_id")`,
    );
    await queryRunner.query(
      `DELETE FROM "messages" m WHERE NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = m."sender_id")`,
    );
    await queryRunner.query(
      `DELETE FROM "interest_requests" r
       WHERE NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = r."tenantId")
          OR NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = r."ownerId")`,
    );
    await queryRunner.query(`ALTER TABLE "interest_requests" ALTER COLUMN "listingId" DROP NOT NULL`);
    await queryRunner.query(
      `UPDATE "interest_requests" r SET "listingId" = NULL
       WHERE r."listingId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "listing" l WHERE l."id" = r."listingId")`,
    );
    await queryRunner.query(
      `UPDATE "interest_requests" r SET "conversationId" = NULL
       WHERE r."conversationId" IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM "conversations" c WHERE c."id" = r."conversationId")`,
    );

    await queryRunner.query(
      `ALTER TABLE "conversations" ADD CONSTRAINT "FK_conversations_participant_one_id" FOREIGN KEY ("participant_one_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "conversations" ADD CONSTRAINT "FK_conversations_participant_two_id" FOREIGN KEY ("participant_two_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" ADD CONSTRAINT "FK_messages_sender_id" FOREIGN KEY ("sender_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "interest_requests" ADD CONSTRAINT "FK_interest_requests_tenant_id" FOREIGN KEY ("tenantId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "interest_requests" ADD CONSTRAINT "FK_interest_requests_owner_id" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "interest_requests" ADD CONSTRAINT "FK_interest_requests_listing_id" FOREIGN KEY ("listingId") REFERENCES "listing"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "interest_requests" ADD CONSTRAINT "FK_interest_requests_conversation_id" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "interest_requests" DROP CONSTRAINT "FK_interest_requests_conversation_id"`);
    await queryRunner.query(`ALTER TABLE "interest_requests" DROP CONSTRAINT "FK_interest_requests_listing_id"`);
    await queryRunner.query(`ALTER TABLE "interest_requests" DROP CONSTRAINT "FK_interest_requests_owner_id"`);
    await queryRunner.query(`ALTER TABLE "interest_requests" DROP CONSTRAINT "FK_interest_requests_tenant_id"`);
    await queryRunner.query(`ALTER TABLE "messages" DROP CONSTRAINT "FK_messages_sender_id"`);
    await queryRunner.query(`ALTER TABLE "conversations" DROP CONSTRAINT "FK_conversations_participant_two_id"`);
    await queryRunner.query(`ALTER TABLE "conversations" DROP CONSTRAINT "FK_conversations_participant_one_id"`);
    // This fails while requests of deleted houses exist (their listingId is NULL): delete them first to go back.
    await queryRunner.query(`ALTER TABLE "interest_requests" ALTER COLUMN "listingId" SET NOT NULL`);
  }
}
