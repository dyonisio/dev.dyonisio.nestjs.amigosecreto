import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { SQSClient } from '@aws-sdk/client-sqs';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  pickBatchDelaySeconds,
  SqsWhatsappQueue,
  WhatsappBatchResult,
  WhatsappMessageItem,
} from './whatsapp/whatsapp-queue';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_PATTERN = /\b(PAPEL-[A-Z0-9]{6})\b/i;

export interface WahaOptInPrompt {
  code: string;
  botPhone: string | null;
  whatsappUrl: string | null;
  messageText: string;
}

/**
 * Cliente fino para a API do WAHA (WhatsApp HTTP API) com:
 * - double opt-in iniciado pelo usuário (resolve @c.us / @lid e reduz risco de banimento);
 * - envio imediato para mensagens únicas;
 * - fila anti-bloqueio (intervalo aleatório 20–60s) para envios em lote (SQS na AWS Lambda
 *   ou fila temporizada em memória em ambiente local).
 */
@Injectable()
export class WahaService implements OnModuleDestroy {
  private readonly logger = new Logger(WahaService.name);
  private sqsQueue: SqsWhatsappQueue | null | undefined;
  private readonly localQueue: Array<{
    item: WhatsappMessageItem;
    onDelivered?: (item: WhatsappMessageItem) => Promise<void>;
  }> = [];
  private localTimer: ReturnType<typeof setTimeout> | null = null;
  private localProcessing = false;

  constructor(private readonly config: ConfigService) {}

  onModuleDestroy(): void {
    if (this.localTimer) {
      clearTimeout(this.localTimer);
      this.localTimer = null;
    }
    this.localQueue.length = 0;
  }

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

  get batchDelayRange(): { minSeconds: number; maxSeconds: number } {
    const minSeconds = this.config.get<number>('waha.batchMinDelaySeconds', 20);
    const maxSeconds = this.config.get<number>('waha.batchMaxDelaySeconds', 60);
    return { minSeconds, maxSeconds };
  }

  get typingDelayRange(): { minMs: number; maxMs: number } {
    const minMs = this.config.get<number>('waha.typingMinMs', 0);
    const maxMs = this.config.get<number>('waha.typingMaxMs', 0);
    return { minMs, maxMs };
  }

  isEnabled(): boolean {
    return Boolean(this.apiUrl && this.apiKey);
  }

  /** Retorna a fila SQS quando `WAHA_QUEUE_URL` está configurada (Lambda em produção). */
  getSqsQueue(): SqsWhatsappQueue | null {
    if (this.sqsQueue !== undefined) return this.sqsQueue;
    const queueUrl = this.config.get<string>('waha.queueUrl');
    if (!queueUrl) {
      this.sqsQueue = null;
      return null;
    }
    const region = this.config.get<string>('waha.sqsRegion', 'us-east-1');
    this.sqsQueue = new SqsWhatsappQueue(new SQSClient({ region }), queueUrl);
    return this.sqsQueue;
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

  /** Monta o link `wa.me` pré-preenchido com a mensagem amigável de ativação para o número do bot. */
  buildOptInPrompt(code: string, groupName: string): WahaOptInPrompt {
    const messageText = `Oi Papelzin! Quero receber avisos do sorteio "${groupName}" no WhatsApp! (Ref: ${code})`;
    const phone = this.botPhone;
    const whatsappUrl = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(messageText)}`
      : null;
    return { code, botPhone: phone, whatsappUrl, messageText };
  }

  /**
   * Quando o WAHA entrega um remetente no formato `@lid` sem telefone no payload, consulta
   * `/api/{session}/lids/{lid}` para tentar resolver o número real (`pn`) e salvá-lo globalmente.
   */
  async resolvePhoneFromLid(lidChatId: string): Promise<string | null> {
    if (!this.isEnabled() || !lidChatId.toLowerCase().endsWith('@lid')) return null;
    try {
      const response = await fetch(
        `${this.apiUrl}/api/${encodeURIComponent(this.session)}/lids/${encodeURIComponent(lidChatId)}`,
        {
          method: 'GET',
          headers: { 'X-Api-Key': this.apiKey },
          signal: AbortSignal.timeout(5_000),
        },
      );
      if (!response.ok) return null;
      const body = (await response.json()) as { pn?: unknown };
      return typeof body?.pn === 'string' && body.pn.trim() ? body.pn.trim() : null;
    } catch {
      return null;
    }
  }

  /**
   * Consulta no WAHA se um número existe no WhatsApp e devolve o `chatId` canônico
   * (já resolvendo o 9º dígito brasileiro). Se o WAHA estiver desligado ou falhar na rede,
   * cai no fallback `${digitsPhone}@c.us`.
   */
  async resolveChatIdForPhone(
    digitsPhone: string,
  ): Promise<{ exists: boolean; chatId: string | null }> {
    const fallback = `${digitsPhone}@c.us`;
    if (!this.isEnabled()) return { exists: true, chatId: fallback };
    try {
      const qs = new URLSearchParams({ phone: digitsPhone, session: this.session });
      const response = await fetch(`${this.apiUrl}/api/contacts/check-exists?${qs.toString()}`, {
        method: 'GET',
        headers: { 'X-Api-Key': this.apiKey },
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) return { exists: true, chatId: fallback };
      const body = (await response.json()) as { numberExists?: unknown; chatId?: unknown };
      if (body?.numberExists === false) {
        return { exists: false, chatId: null };
      }
      const chatId =
        typeof body?.chatId === 'string' && body.chatId.trim() ? body.chatId.trim() : fallback;
      return { exists: true, chatId };
    } catch {
      return { exists: true, chatId: fallback };
    }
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

  /** Envia uma mensagem única de texto pelo WAHA simulando "digitando..." antes do envio. */
  async sendText(chatId: string, text: string): Promise<boolean> {
    if (!this.isEnabled()) return false;
    await this.simulateTyping(chatId);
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
          linkPreview: false,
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

  /**
   * Simula presença humana ("digitando..." por 1,5s–3,5s) antes de enviar a mensagem.
   * Falhas nos endpoints de presença são ignoradas para nunca bloquear o envio real.
   */
  private async simulateTyping(chatId: string): Promise<void> {
    const { minMs, maxMs } = this.typingDelayRange;
    const safeMin = Math.max(0, Math.floor(minMs));
    const safeMax = Math.max(safeMin, Math.floor(maxMs));
    if (safeMax <= 0) return;

    const durationMs = safeMax === safeMin ? safeMin : randomInt(safeMin, safeMax + 1);
    await this.postPresence('startTyping', chatId);
    await new Promise<void>((resolve) => setTimeout(resolve, durationMs));
    await this.postPresence('stopTyping', chatId);
  }

  private async postPresence(action: 'startTyping' | 'stopTyping', chatId: string): Promise<void> {
    try {
      await fetch(`${this.apiUrl}/api/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': this.apiKey,
        },
        body: JSON.stringify({ session: this.session, chatId }),
        signal: AbortSignal.timeout(3_000),
      });
    } catch {
      // Presença é apenas best-effort; não impede o envio do texto
    }
  }

  /**
   * Envia 1 mensagem na hora ou enfileira lotes (2+ destinatários) com espaçamento aleatório
   * de 20s a 60s entre cada envio para proteger o número contra bloqueio.
   */
  async sendBatch(
    items: WhatsappMessageItem[],
    onDelivered?: (item: WhatsappMessageItem) => Promise<void>,
  ): Promise<WhatsappBatchResult> {
    if (items.length === 0) return { sent: 0, queued: 0, failed: 0 };
    if (!this.isEnabled()) return { sent: 0, queued: 0, failed: items.length };

    if (items.length === 1) {
      const ok = await this.sendText(items[0].chatId, items[0].text);
      if (ok && onDelivered) await onDelivered(items[0]);
      return { sent: ok ? 1 : 0, queued: 0, failed: ok ? 0 : 1 };
    }

    const sqsQueue = this.getSqsQueue();
    if (sqsQueue) {
      try {
        await sqsQueue.enqueue({ items }, 0);
        return { sent: 0, queued: items.length, failed: 0 };
      } catch (err) {
        this.logger.warn(`Falha ao enfileirar lote de WhatsApp no SQS: ${(err as Error).message}`);
        return { sent: 0, queued: 0, failed: items.length };
      }
    }

    const { maxSeconds } = this.batchDelayRange;
    if (maxSeconds <= 0) {
      let sent = 0;
      let failed = 0;
      for (const item of items) {
        const ok = await this.sendText(item.chatId, item.text);
        if (ok) {
          sent++;
          if (onDelivered) await onDelivered(item);
        } else {
          failed++;
        }
      }
      return { sent, queued: 0, failed };
    }

    this.enqueueLocalPaced(items, onDelivered);
    return { sent: 0, queued: items.length, failed: 0 };
  }

  /** Fila local em memória (para dev/VPS sem SQS): envia 1 por vez aguardando 20–60s. */
  private enqueueLocalPaced(
    items: WhatsappMessageItem[],
    onDelivered?: (item: WhatsappMessageItem) => Promise<void>,
  ): void {
    this.localQueue.push(...items.map((item) => ({ item, onDelivered })));
    if (!this.localProcessing && !this.localTimer) {
      void this.drainLocalQueue();
    }
  }

  private async drainLocalQueue(): Promise<void> {
    this.localProcessing = true;
    const next = this.localQueue.shift();
    if (next) {
      const ok = await this.sendText(next.item.chatId, next.item.text);
      if (ok && next.onDelivered) {
        await next.onDelivered(next.item).catch(() => undefined);
      }
    }
    this.localProcessing = false;

    if (this.localQueue.length > 0) {
      const { minSeconds, maxSeconds } = this.batchDelayRange;
      const delayMs = pickBatchDelaySeconds(minSeconds, maxSeconds) * 1000;
      this.localTimer = setTimeout(() => {
        this.localTimer = null;
        void this.drainLocalQueue();
      }, delayMs);
      this.localTimer.unref?.();
    }
  }
}
