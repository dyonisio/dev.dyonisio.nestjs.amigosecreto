import { MigrationInterface, QueryRunner } from 'typeorm';

/** Registra quando o resultado do sorteio foi entregue com sucesso no WhatsApp do participante. */
export class AddSecretSantaDrawWhatsappSentAt1762700000000 implements MigrationInterface {
  name = 'AddSecretSantaDrawWhatsappSentAt1762700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "secret_santa_participants" ADD "drawWhatsappSentAt" TIMESTAMP`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "secret_santa_participants" DROP COLUMN "drawWhatsappSentAt"`,
    );
  }
}
