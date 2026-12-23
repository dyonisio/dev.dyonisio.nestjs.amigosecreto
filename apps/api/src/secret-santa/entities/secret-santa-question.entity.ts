import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { SecretSantaGroup } from './secret-santa-group.entity';
import { SecretSantaParticipant } from './secret-santa-participant.entity';

/**
 * Pergunta anônima entre quem tirou (`askerParticipantId`) e quem foi tirado (`targetParticipantId`).
 * O autor (`askerParticipantId`) nunca é retornado para o destinatário.
 */
@Entity({ name: 'secret_santa_questions' })
export class SecretSantaQuestion {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_secret_santa_questions_id' })
  id: string;

  @Index('IDX_secret_santa_questions_groupId')
  @Column({ type: 'uuid' })
  groupId: string;

  @ManyToOne(() => SecretSantaGroup, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'groupId',
    foreignKeyConstraintName: 'FK_secret_santa_questions_groupId',
  })
  group?: SecretSantaGroup;

  @Index('IDX_secret_santa_questions_askerParticipantId')
  @Column({ type: 'uuid' })
  askerParticipantId: string;

  @ManyToOne(() => SecretSantaParticipant, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'askerParticipantId',
    foreignKeyConstraintName: 'FK_secret_santa_questions_askerParticipantId',
  })
  askerParticipant?: SecretSantaParticipant;

  @Index('IDX_secret_santa_questions_targetParticipantId')
  @Column({ type: 'uuid' })
  targetParticipantId: string;

  @ManyToOne(() => SecretSantaParticipant, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'targetParticipantId',
    foreignKeyConstraintName: 'FK_secret_santa_questions_targetParticipantId',
  })
  targetParticipant?: SecretSantaParticipant;

  @Column({ type: 'varchar', length: 500 })
  question: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  answer: string | null;

  @Column({ type: Date, nullable: true })
  answeredAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
