import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Registro global de números de WhatsApp que já iniciaram conversa com o bot Papelzin.
 *
 * Como o usuário enviou a primeira mensagem para o bot, este contato passa a ser considerado
 * seguro (double opt-in concluído): reutilizar o mesmo celular em outros participantes
 * (ex.: mãe cadastrando ela e o filho) ou em futuros sorteios ativa os avisos automaticamente,
 * sem precisar mandar outra mensagem ao bot.
 */
@Entity('secret_santa_whatsapp_contacts')
export class SecretSantaWhatsappContact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Chave canônica do telefone (ex.: 55 + DDD + 8 dígitos no Brasil, sem ambiguidade do 9º dígito). */
  @Index('UQ_secret_santa_whatsapp_contacts_phoneKey', { unique: true })
  @Column({ type: 'varchar', length: 32 })
  phoneKey: string;

  /** Último número bruto/legível recebido ou informado. */
  @Column({ type: 'varchar', length: 32, nullable: true })
  rawPhone: string | null;

  /** ChatId real entregue pelo WAHA (@c.us ou @lid) para envio direto sem erro de formato. */
  @Column({ type: 'varchar', length: 80 })
  chatId: string;

  @Column()
  verifiedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
