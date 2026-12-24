import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cria a tabela global de contatos WhatsApp verificados (números seguros que já mandaram
 * mensagem ao bot Papelzin), permitindo auto-ativação em outros participantes e sorteios.
 */
export class AddSecretSantaWhatsappContacts1762600000000 implements MigrationInterface {
  name = 'AddSecretSantaWhatsappContacts1762600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "secret_santa_whatsapp_contacts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "phoneKey" character varying(32) NOT NULL,
        "rawPhone" character varying(32),
        "chatId" character varying(80) NOT NULL,
        "verifiedAt" TIMESTAMP NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_secret_santa_whatsapp_contacts" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_secret_santa_whatsapp_contacts_phoneKey" ON "secret_santa_whatsapp_contacts" ("phoneKey")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_secret_santa_whatsapp_contacts_phoneKey"`);
    await queryRunner.query(`DROP TABLE "secret_santa_whatsapp_contacts"`);
  }
}
