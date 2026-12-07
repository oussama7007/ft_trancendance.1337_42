import { MigrationInterface, QueryRunner } from 'typeorm';

// Remembers who uploaded each listing photo and video, so a listing can only
// use files its own owner uploaded. Files of listings published before this
// table have no row: they stay where they are and nobody else can reuse them.
export class CreateListingUploads1796600000000 implements MigrationInterface {
  name = 'CreateListingUploads1796600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "listing_uploads" (
      "id" SERIAL NOT NULL,
      "fileName" character varying NOT NULL,
      "ownerId" integer NOT NULL,
      "listingId" integer,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_listing_uploads" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_listing_uploads_file_name" UNIQUE ("fileName"),
      CONSTRAINT "FK_listing_uploads_owner" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE,
      CONSTRAINT "FK_listing_uploads_listing" FOREIGN KEY ("listingId") REFERENCES "listing"("id") ON DELETE CASCADE
    )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "listing_uploads"`);
  }
}
