import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adiciona grupos familiares salvos nos sorteios e confirma pedidos antigos de "Sou eu!"
 * que estavam pendentes de aprovação (agora o fluxo é instantâneo).
 */
export class AddSecretSantaFamilyGroups1762400000000 implements MigrationInterface {
  name = 'AddSecretSantaFamilyGroups1762400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "secret_santa_groups" ADD "familyGroups" text`);

    await queryRunner.query(`
      UPDATE "secret_santa_participants"
      SET "claimStatus" = 'claimed',
          "userId" = COALESCE("userId", "pendingClaimUserId"),
          "accessTokenHash" = COALESCE("pendingClaimTokenHash", "accessTokenHash"),
          "contactEmail" = COALESCE("contactEmail", "pendingClaimEmail"),
          "pendingClaimUserId" = NULL,
          "pendingClaimTokenHash" = NULL,
          "pendingClaimEmail" = NULL,
          "pendingClaimNote" = NULL
      WHERE "claimStatus" = 'pending'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "secret_santa_groups" DROP COLUMN "familyGroups"`);
  }
}
