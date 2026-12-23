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

/** Restrição de sorteio: `participantId` não pode tirar `excludedParticipantId`. */
@Entity({ name: 'secret_santa_exclusions' })
@Index('UQ_secret_santa_exclusions_pair', ['groupId', 'participantId', 'excludedParticipantId'], {
  unique: true,
})
export class SecretSantaExclusion {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_secret_santa_exclusions_id' })
  id: string;

  @Index('IDX_secret_santa_exclusions_groupId')
  @Column({ type: 'uuid' })
  groupId: string;

  @ManyToOne(() => SecretSantaGroup, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'groupId',
    foreignKeyConstraintName: 'FK_secret_santa_exclusions_groupId',
  })
  group?: SecretSantaGroup;

  @Column({ type: 'uuid' })
  participantId: string;

  @ManyToOne(() => SecretSantaParticipant, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'participantId',
    foreignKeyConstraintName: 'FK_secret_santa_exclusions_participantId',
  })
  participant?: SecretSantaParticipant;

  @Column({ type: 'uuid' })
  excludedParticipantId: string;

  @ManyToOne(() => SecretSantaParticipant, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'excludedParticipantId',
    foreignKeyConstraintName: 'FK_secret_santa_exclusions_excludedParticipantId',
  })
  excludedParticipant?: SecretSantaParticipant;

  @CreateDateColumn()
  createdAt: Date;
}
