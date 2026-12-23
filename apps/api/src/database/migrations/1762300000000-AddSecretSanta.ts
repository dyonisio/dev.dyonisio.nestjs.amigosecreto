import { MigrationInterface, QueryRunner } from 'typeorm';

/** Tabelas do Papelzin (Amigo Secreto / Amigo Havaiana): grupos, participantes, restrições e perguntas anônimas. */
export class AddSecretSanta1762300000000 implements MigrationInterface {
  name = 'AddSecretSanta1762300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "secret_santa_groups" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "ownerId" uuid NOT NULL,
        "name" character varying(120) NOT NULL,
        "description" character varying(1000),
        "theme" character varying(24) NOT NULL DEFAULT 'havaianas',
        "status" character varying(24) NOT NULL DEFAULT 'open',
        "eventDate" TIMESTAMP,
        "eventLocation" character varying(200),
        "budgetMinCents" integer,
        "budgetMaxCents" integer,
        "inviteCode" character varying(32) NOT NULL,
        "allowSelfJoin" boolean NOT NULL DEFAULT true,
        "requireGiftInfo" boolean NOT NULL DEFAULT true,
        "giftFields" text NOT NULL,
        "drawnAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_secret_santa_groups_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_secret_santa_groups_ownerId" FOREIGN KEY ("ownerId")
          REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_secret_santa_groups_inviteCode" ON "secret_santa_groups" ("inviteCode")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_secret_santa_groups_ownerId" ON "secret_santa_groups" ("ownerId")`,
    );

    await queryRunner.query(`
      CREATE TABLE "secret_santa_participants" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "groupId" uuid NOT NULL,
        "userId" uuid,
        "displayName" character varying(100) NOT NULL,
        "nickname" character varying(60),
        "contactEmail" character varying(255),
        "claimStatus" character varying(24) NOT NULL DEFAULT 'unclaimed',
        "pendingClaimUserId" uuid,
        "pendingClaimTokenHash" character varying(64),
        "pendingClaimEmail" character varying(255),
        "pendingClaimNote" character varying(200),
        "accessTokenHash" character varying(64),
        "accessTokenEncrypted" text,
        "pinHash" character varying(255),
        "giftPreferences" text,
        "giftInfoCompleted" boolean NOT NULL DEFAULT false,
        "assignedToId" uuid,
        "revealedAt" TIMESTAMP,
        "giftBought" boolean NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_secret_santa_participants_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_secret_santa_participants_groupId" FOREIGN KEY ("groupId")
          REFERENCES "secret_santa_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_secret_santa_participants_userId" FOREIGN KEY ("userId")
          REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
        CONSTRAINT "FK_secret_santa_participants_assignedToId" FOREIGN KEY ("assignedToId")
          REFERENCES "secret_santa_participants"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_secret_santa_participants_accessTokenHash" ON "secret_santa_participants" ("accessTokenHash")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_secret_santa_participants_groupId" ON "secret_santa_participants" ("groupId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_secret_santa_participants_userId" ON "secret_santa_participants" ("userId")`,
    );

    await queryRunner.query(`
      CREATE TABLE "secret_santa_exclusions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "groupId" uuid NOT NULL,
        "participantId" uuid NOT NULL,
        "excludedParticipantId" uuid NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_secret_santa_exclusions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_secret_santa_exclusions_groupId" FOREIGN KEY ("groupId")
          REFERENCES "secret_santa_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_secret_santa_exclusions_participantId" FOREIGN KEY ("participantId")
          REFERENCES "secret_santa_participants"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_secret_santa_exclusions_excludedParticipantId" FOREIGN KEY ("excludedParticipantId")
          REFERENCES "secret_santa_participants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_secret_santa_exclusions_pair" ON "secret_santa_exclusions" ("groupId", "participantId", "excludedParticipantId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_secret_santa_exclusions_groupId" ON "secret_santa_exclusions" ("groupId")`,
    );

    await queryRunner.query(`
      CREATE TABLE "secret_santa_questions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "groupId" uuid NOT NULL,
        "askerParticipantId" uuid NOT NULL,
        "targetParticipantId" uuid NOT NULL,
        "question" character varying(500) NOT NULL,
        "answer" character varying(500),
        "answeredAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_secret_santa_questions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_secret_santa_questions_groupId" FOREIGN KEY ("groupId")
          REFERENCES "secret_santa_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_secret_santa_questions_askerParticipantId" FOREIGN KEY ("askerParticipantId")
          REFERENCES "secret_santa_participants"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_secret_santa_questions_targetParticipantId" FOREIGN KEY ("targetParticipantId")
          REFERENCES "secret_santa_participants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_secret_santa_questions_groupId" ON "secret_santa_questions" ("groupId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_secret_santa_questions_askerParticipantId" ON "secret_santa_questions" ("askerParticipantId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_secret_santa_questions_targetParticipantId" ON "secret_santa_questions" ("targetParticipantId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "secret_santa_questions"`);
    await queryRunner.query(`DROP TABLE "secret_santa_exclusions"`);
    await queryRunner.query(`DROP TABLE "secret_santa_participants"`);
    await queryRunner.query(`DROP TABLE "secret_santa_groups"`);
  }
}
