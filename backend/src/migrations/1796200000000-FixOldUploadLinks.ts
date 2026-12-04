import { MigrationInterface, QueryRunner } from 'typeorm';

const OLD_BASE = 'http://localhost:3000/uploads/';

export class FixOldUploadLinks1796200000000 implements MigrationInterface {
  name = 'FixOldUploadLinks1796200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const publicUrl = process.env.PUBLIC_API_URL;
    if (!publicUrl) return;

    const newBase = `${publicUrl}/uploads/`;
    if (newBase === OLD_BASE) return;

    for (const column of ['imageUrl', 'images', 'video']) {
      await queryRunner.query(
        `UPDATE "listing" SET "${column}" = replace("${column}", $1, $2) WHERE "${column}" LIKE $3`,
        [OLD_BASE, newBase, `%${OLD_BASE}%`],
      );
    }
  }

  public async down(): Promise<void> {}
}
