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
import type { ClaimStatus, GiftPreferences } from '../secret-santa.types';
import { SecretSantaGroup } from './secret-santa-group.entity';

/**
 * Participante de um grupo: pode ser adicionado manualmente pelo organizador (sem conta)
 * e depois reivindicado ("Sou eu!") com conta ou como convidado por link secreto individual.
 */
@Entity({ name: 'secret_santa_participants' })
@Index('UQ_secret_santa_participants_accessTokenHash', ['accessTokenHash'], { unique: true })
@Index('UQ_secret_santa_participants_whatsappOptInCode', ['whatsappOptInCode'], { unique: true })
export class SecretSantaParticipant {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_secret_santa_participants_id' })
  id: string;

  @Index('IDX_secret_santa_participants_groupId')
  @Column({ type: 'uuid' })
  groupId: string;

  @ManyToOne(() => SecretSantaGroup, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'groupId',
    foreignKeyConstraintName: 'FK_secret_santa_participants_groupId',
  })
  group?: SecretSantaGroup;

  @Index('IDX_secret_santa_participants_userId')
  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_secret_santa_participants_userId' })
  user?: User | null;

  @Column({ type: 'varchar', length: 100 })
  displayName: string;

  @Column({ type: 'varchar', length: 60, nullable: true })
  nickname: string | null;

  /** E-mail informado pelo organizador ou salvo pelo participante convidado para avisos. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  contactEmail: string | null;

  /** Número de celular/WhatsApp informado pelo organizador ou participante (opcional). */
  @Column({ type: 'varchar', length: 32, nullable: true })
  whatsappPhone: string | null;

  /** ChatId verificado retornado pelo WAHA (@c.us ou @lid) após o participante enviar o código ao bot. */
  @Column({ type: 'varchar', length: 80, nullable: true })
  whatsappChatId: string | null;

  /** Código curto (ex.: PAPEL-7K3M9P) usado no double opt-in iniciado pelo usuário no WhatsApp. */
  @Column({ type: 'varchar', length: 24, nullable: true })
  whatsappOptInCode: string | null;

  /** Momento em que o participante confirmou o recebimento de avisos mandando o código ao bot. */
  @Column({ type: Date, nullable: true })
  whatsappOptInAt: Date | null;

  /** Momento em que o resultado do sorteio foi entregue com sucesso via WhatsApp. */
  @Column({ type: Date, nullable: true })
  drawWhatsappSentAt: Date | null;

  @Column({ type: 'varchar', length: 24, default: 'unclaimed' })
  claimStatus: ClaimStatus;

  /** Usuário logado aguardando aprovação do organizador no fluxo "Sou eu!". */
  @Column({ type: 'uuid', nullable: true })
  pendingClaimUserId: string | null;

  /** Hash SHA-256 do token gerado para o convidado (sem conta) que pediu "Sou eu!". */
  @Column({ type: 'varchar', length: 64, nullable: true })
  pendingClaimTokenHash: string | null;

  /** E-mail opcional informado no pedido "Sou eu!". */
  @Column({ type: 'varchar', length: 255, nullable: true })
  pendingClaimEmail: string | null;

  /** Recado curto para o organizador reconhecer quem clicou em "Sou eu!". */
  @Column({ type: 'varchar', length: 200, nullable: true })
  pendingClaimNote: string | null;

  /** Hash SHA-256 do token de acesso individual (/p/:token). */
  @Column({ type: 'varchar', length: 64, nullable: true })
  accessTokenHash: string | null;

  /**
   * Token individual cifrado (AES-256-GCM) para o organizador poder copiar/reenviar pelo WhatsApp.
   * É limpo quando o participante vincula uma conta (userId), garantindo sigilo total.
   */
  @Column({ type: 'text', nullable: true })
  accessTokenEncrypted: string | null;

  /** Hash bcrypt do PIN opcional (4-6 dígitos) definido pelo participante sem cadastro. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  pinHash: string | null;

  /** Preferências de presente (número da Havaiana, estilo, cores, dicas, links...). */
  @Column({ type: 'simple-json', nullable: true })
  giftPreferences: GiftPreferences | null;

  @Column({ type: 'boolean', default: false })
  giftInfoCompleted: boolean;

  /** Quem este participante tirou no sorteio. Nunca exposto ao organizador nem em listagens. */
  @Column({ type: 'uuid', nullable: true })
  assignedToId: string | null;

  @ManyToOne(() => SecretSantaParticipant, { onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'assignedToId',
    foreignKeyConstraintName: 'FK_secret_santa_participants_assignedToId',
  })
  assignedTo?: SecretSantaParticipant | null;

  /** Momento em que clicou em "Sortear / Revelar meu amigo". */
  @Column({ type: Date, nullable: true })
  revealedAt: Date | null;

  /** Checklist pessoal "Já comprei o presente". */
  @Column({ type: 'boolean', default: false })
  giftBought: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
