import { MigrationInterface, QueryRunner } from 'typeorm';

// The title (and city) of a house is kept with the messages and requests about it, so the chat can still
// say which house it was after the house is deleted. Filled now for the messages and requests that exist.

// {"en": …, "fr": …, "ar": …} from the three columns of a listing; an empty language takes another one.
const localized = (en: string, fr: string, ar: string) =>
  `jsonb_build_object(
     'en', COALESCE(NULLIF(l."${en}", ''), NULLIF(l."${fr}", ''), l."${ar}"),
     'fr', COALESCE(NULLIF(l."${fr}", ''), NULLIF(l."${en}", ''), l."${ar}"),
     'ar', COALESCE(NULLIF(l."${ar}", ''), NULLIF(l."${fr}", ''), l."${en}"))`;

const TITLE = localized('titleEn', 'titleFr', 'titleAr');
const CITY = localized('cityEn', 'cityFr', 'cityAr');

export class KeepListingTitles1796200000000 implements MigrationInterface {
  name = 'KeepListingTitles1796200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "messages" ADD "listing_snapshot" jsonb`);
    await queryRunner.query(`ALTER TABLE "interest_requests" ADD "listingTitle" jsonb`);
    await queryRunner.query(
      `UPDATE "messages" m SET "listing_snapshot" = jsonb_build_object('title', ${TITLE}, 'city', ${CITY})
         FROM "listing" l WHERE l."id" = m."listing_id"`,
    );
    await queryRunner.query(
      `UPDATE "interest_requests" r SET "listingTitle" = ${TITLE} FROM "listing" l WHERE l."id" = r."listingId"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "interest_requests" DROP COLUMN "listingTitle"`);
    await queryRunner.query(`ALTER TABLE "messages" DROP COLUMN "listing_snapshot"`);
  }
}
