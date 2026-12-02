import { MigrationInterface, QueryRunner } from "typeorm";

export class AddGoogleToRegistrationSession1795600000000 implements MigrationInterface {
    name = 'AddGoogleToRegistrationSession1795600000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "registration_session" ADD "googleId" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "registration_session" DROP COLUMN "googleId"`);
    }
}
