import { MigrationInterface, QueryRunner } from 'typeorm';

export class HandshakeUserRules1795800000000 implements MigrationInterface {
  name = 'HandshakeUserRules1795800000000';

  // links the owner and the client to users and they cant be the same
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "handshakes" ADD CONSTRAINT "FK_handshakes_owner" FOREIGN KEY ("owner_id") REFERENCES "user"("id") ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE "handshakes" ADD CONSTRAINT "FK_handshakes_client" FOREIGN KEY ("client_id") REFERENCES "user"("id") ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE "handshakes" ADD CONSTRAINT "CHK_handshake_different_users" CHECK ("owner_id" <> "client_id")`);
  }

  // removes the rules
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "handshakes" DROP CONSTRAINT "CHK_handshake_different_users"`);
    await queryRunner.query(`ALTER TABLE "handshakes" DROP CONSTRAINT "FK_handshakes_client"`);
    await queryRunner.query(`ALTER TABLE "handshakes" DROP CONSTRAINT "FK_handshakes_owner"`);
  }
}
