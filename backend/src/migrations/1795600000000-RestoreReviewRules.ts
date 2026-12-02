import { MigrationInterface, QueryRunner } from 'typeorm';

export class RestoreReviewRules1795600000000 implements MigrationInterface {
  name = 'RestoreReviewRules1795600000000';

  // puts back the review rules and adds the tenant role
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT IF EXISTS "FK_92e950a2513a79bb3fab273c92e"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT IF EXISTS "FK_1123bdcd1a413af360b73464d4a"`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "FK_reviews_reviewer" FOREIGN KEY ("reviewer_id") REFERENCES "user"("id") ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "FK_reviews_reviewed" FOREIGN KEY ("reviewed_id") REFERENCES "user"("id") ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "FK_reviews_handshake" FOREIGN KEY ("handshake_id") REFERENCES "handshakes"("id") ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "CHK_review_rating" CHECK ("rating" >= 1 AND "rating" <= 5)`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "CHK_review_role" CHECK ("role" IN ('owner', 'tenant', 'roommate'))`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "CHK_review_comment_length" CHECK (char_length("comment") BETWEEN 1 AND 500)`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "CHK_review_different_users" CHECK ("reviewer_id" <> "reviewed_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_reviews_reviewed_id" ON "reviews" ("reviewed_id")`);
  }

  // goes back to the rules before this migration
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_reviews_reviewed_id"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT "CHK_review_different_users"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT "CHK_review_comment_length"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT "CHK_review_role"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT "CHK_review_rating"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT "FK_reviews_handshake"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT "FK_reviews_reviewed"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT "FK_reviews_reviewer"`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "FK_1123bdcd1a413af360b73464d4a" FOREIGN KEY ("handshake_id") REFERENCES "handshakes"("id")`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "FK_92e950a2513a79bb3fab273c92e" FOREIGN KEY ("reviewer_id") REFERENCES "user"("id")`);
  }
}
