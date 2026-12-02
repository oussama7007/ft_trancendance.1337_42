import { MigrationInterface, QueryRunner } from 'typeorm';

// One row per user who muted a conversation: their messages still arrive and count
// as unread, but that user gets no toast, sound or desktop notification for them.
export class CreateConversationMutes1795600000000 implements MigrationInterface {
  name = 'CreateConversationMutes1795600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "conversation_mutes" (
      "user_id" integer NOT NULL,
      "conversation_id" integer NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_conversation_mutes" PRIMARY KEY ("user_id", "conversation_id"),
      CONSTRAINT "FK_conversation_mutes_user" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE,
      CONSTRAINT "FK_conversation_mutes_conversation" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE
    )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "conversation_mutes"`);
  }
}
