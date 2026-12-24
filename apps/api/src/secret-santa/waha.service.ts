import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_PATTERN = /\b(PAPEL-[A-Z0-9]{6})\b/i;

export interface WahaOptInPrompt {
  code: string;
  botPhone: string | null;
  whatsappUrl: string | null;
  messageText: string;
}

/**
 * Cliente fino para a API do WAHA (WhatsApp HTTP API) com suporte a double opt-in
 * iniciado pelo usuário (evita banimento no WhatsApp e resolve @c.us / @lid automaticamente).
 */
@Injectable()
export class WahaService {
  private readonly logger = new Logger(WahaService.name);

  constructor(private readonly config: ConfigService) {}

  get apiUrl(): string {
    return this.config.get<string>('waha.apiUrl', '');
  }

  get apiKey(): string {
    return this.config.get<string>('waha.apiKey', '');
  }

  get session(): string {
    return this.config.get<string>('waha.session', 'default');
  }

  get botPhone(): string | null {
    const raw = this.config.get<string>('waha.botPhone', '').replace(/\D/g, '');
    return raw.length >= 10 ? raw : null;
  }

  get webhookSecret(): string {
    return this.config.get<string>('waha.webhookSecret', '');
  }

  isEnabled(): boolean {
    return Boolean(this.apiUrl && this.apiKey);
  }

  /** Gera um código legível (sem 0/O/1/I) para o usuário enviar ao bot no WhatsApp. */
  generateOptInCode(): string {
    const bytes = randomBytes(6);
    let suffix = '';
    for (const byte of bytes) {
      suffix += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    }
    return `PAPEL-${suffix}`;
  }

  /** Extrai o código `PAPEL-XXXXXX` do corpo de uma mensagem recebida via webhook. */
  extractOptInCode(text: string | null | undefined): string | null {
    if (!text) return null;
    const match = text.match(CODE_PATTERN);
    return match ? match[1].toUpperCase() : null;
  }

  /** Monta o link `wa.me` pré-preenchido com a mensagem de opt-in para o número do bot. */
  buildOptInPrompt(code: string, groupName: string): WahaOptInPrompt {
    const messageText = `Oi Papelzin! Quero receber notificações do sorteio "${groupName}" no WhatsApp. Código: ${code}`;
    const phone = this.botPhone;
    const whatsappUrl = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(messageText)}`
      : null;
    return { code, botPhone: phone, whatsappUrl, messageText };
  }

  /** Valida o segredo configurado para o webhook do WAHA em tempo constante. */
  verifyWebhookSecret(provided: string | null | undefined): boolean {
    const expected = this.webhookSecret;
    if (!expected || !provided) return false;
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  /** Envia uma mensagem de texto pelo WAHA para um `chatId` já verificado (@c.us ou @lid). */
  async sendText(chatId: string, text: string): Promise<boolean> {
    if (!this.isEnabled()) return false;
    try {
      const response = await fetch(`${this.apiUrl}/api/sendText`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': this.apiKey,
        },
        body: JSON.stringify({
          session: this.session,
          chatId,
          text,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) {
        this.logger.warn(`WAHA sendText retornou HTTP ${response.status} para ${chatId}`);
        return false;
      }
      return true;
    } catch (err) {
      this.logger.warn(`Falha ao enviar WhatsApp via WAHA: ${(err as Error).message}`);
      return false;
    }
  }
}
