import { MigrationInterface, QueryRunner } from 'typeorm';

/** Adiciona campos de WhatsApp e confirmação (double opt-in via código no bot WAHA) nos participantes. */
export class AddSecretSantaWhatsapp1762500000000 implements MigrationInterface {
  name = 'AddSecretSantaWhatsapp1762500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "secret_santa_participants" ADD "whatsappPhone" character varying(32)`,
    );
    await queryRunner.query(
      `ALTER TABLE "secret_santa_participants" ADD "whatsappChatId" character varying(80)`,
    );
    await queryRunner.query(
      `ALTER TABLE "secret_santa_participants" ADD "whatsappOptInCode" character varying(24)`,
    );
    await queryRunner.query(
      `ALTER TABLE "secret_santa_participants" ADD "whatsappOptInAt" TIMESTAMP`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_secret_santa_participants_whatsappOptInCode" ON "secret_santa_participants" ("whatsappOptInCode")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_secret_santa_participants_whatsappOptInCode"`);
    await queryRunner.query(
      `ALTER TABLE "secret_santa_participants" DROP COLUMN "whatsappOptInAt"`,
    );
    await queryRunner.query(
      `ALTER TABLE "secret_santa_participants" DROP COLUMN "whatsappOptInCode"`,
    );
    await queryRunner.query(`ALTER TABLE "secret_santa_participants" DROP COLUMN "whatsappChatId"`);
    await queryRunner.query(`ALTER TABLE "secret_santa_participants" DROP COLUMN "whatsappPhone"`);
  }
}
