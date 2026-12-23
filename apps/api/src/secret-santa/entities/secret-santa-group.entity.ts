import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import type {
  FamilyGroup,
  GiftFieldConfig,
  SecretSantaStatus,
  SecretSantaTheme,
} from '../secret-santa.types';

/** Grupo/evento de Amigo Secreto (ou Amigo Havaiana, Amigo Chocolate, etc.). */
@Entity({ name: 'secret_santa_groups' })
@Index('UQ_secret_santa_groups_inviteCode', ['inviteCode'], { unique: true })
export class SecretSantaGroup {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_secret_santa_groups_id' })
  id: string;

  @Index('IDX_secret_santa_groups_ownerId')
  @Column({ type: 'uuid' })
  ownerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId', foreignKeyConstraintName: 'FK_secret_santa_groups_ownerId' })
  owner?: User;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 24, default: 'havaianas' })
  theme: SecretSantaTheme;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: SecretSantaStatus;

  @Column({ type: Date, nullable: true })
  eventDate: Date | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  eventLocation: string | null;

  @Column({ type: 'int', nullable: true })
  budgetMinCents: number | null;

  @Column({ type: 'int', nullable: true })
  budgetMaxCents: number | null;

  /** Código curto usado no link público do grupo (/c/:inviteCode). */
  @Column({ type: 'varchar', length: 32 })
  inviteCode: string;

  /** Permite que pessoas fora da lista manual se inscrevam pelo link do grupo. */
  @Column({ type: 'boolean', default: true })
  allowSelfJoin: boolean;

  /** Avisa/exige que os dados do presente (ex.: numeração) sejam preenchidos antes do sorteio. */
  @Column({ type: 'boolean', default: true })
  requireGiftInfo: boolean;

  /** Campos de presente habilitados e obrigatórios neste grupo. */
  @Column({ type: 'simple-json' })
  giftFields: GiftFieldConfig[];

  /** Grupos familiares salvos (integrantes do mesmo grupo não se tiram entre si). */
  @Column({ type: 'simple-json', nullable: true })
  familyGroups: FamilyGroup[] | null;

  @Column({ type: Date, nullable: true })
  drawnAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
