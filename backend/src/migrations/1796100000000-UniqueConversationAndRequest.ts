import { MigrationInterface, QueryRunner } from 'typeorm';

// Two clicks at the same moment could create two chats between the same people, or the same request twice.
// Duplicates already saved are merged first: their messages, mutes and requests move to the oldest chat,
// and for a request the accepted one (or else the newest) is kept.
export class UniqueConversationAndRequest1796100000000 implements MigrationInterface {
  name = 'UniqueConversationAndRequest1796100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TEMP TABLE "conversation_merge" AS
      SELECT "id" AS "old_id", "keep_id" FROM (
        SELECT "id", MIN("id") OVER (
          PARTITION BY LEAST("participant_one_id", "participant_two_id"), GREATEST("participant_one_id", "participant_two_id")
        ) AS "keep_id"
        FROM "conversations"
      ) AS "pairs"
      WHERE "id" <> "keep_id"`);
    await queryRunner.query(
      `UPDATE "messages" SET "conversation_id" = m."keep_id" FROM "conversation_merge" m WHERE "messages"."conversation_id" = m."old_id"`,
    );
    await queryRunner.query(
      `INSERT INTO "conversation_mutes" ("user_id", "conversation_id")
       SELECT cm."user_id", m."keep_id" FROM "conversation_mutes" cm JOIN "conversation_merge" m ON cm."conversation_id" = m."old_id"
       ON CONFLICT DO NOTHING`,
    );
    await queryRunner.query(
      `DELETE FROM "conversation_mutes" WHERE "conversation_id" IN (SELECT "old_id" FROM "conversation_merge")`,
    );
    await queryRunner.query(
      `UPDATE "interest_requests" SET "conversationId" = m."keep_id" FROM "conversation_merge" m WHERE "interest_requests"."conversationId" = m."old_id"`,
    );
    await queryRunner.query(`DELETE FROM "conversations" WHERE "id" IN (SELECT "old_id" FROM "conversation_merge")`);
    await queryRunner.query(`DROP TABLE "conversation_merge"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_conversations_pair" ON "conversations" (LEAST("participant_one_id", "participant_two_id"), GREATEST("participant_one_id", "participant_two_id"))`,
    );

    await queryRunner.query(`
      DELETE FROM "interest_requests" WHERE "id" IN (
        SELECT "id" FROM (
          SELECT "id", ROW_NUMBER() OVER (
            PARTITION BY "tenantId", "listingId", "kind"
            ORDER BY ("status" = 'ACCEPTED') DESC, "updatedAt" DESC, "id" DESC
          ) AS "rank"
          FROM "interest_requests"
        ) AS "ranked"
        WHERE "rank" > 1
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_interest_requests_tenant_listing_kind" ON "interest_requests" ("tenantId", "listingId", "kind")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_interest_requests_tenant_listing_kind"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_conversations_pair"`);
  }
}
