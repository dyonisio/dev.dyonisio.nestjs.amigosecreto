import { randomInt } from 'node:crypto';
import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';

export interface WhatsappMessageItem {
  chatId: string;
  text: string;
  /** Quando presente (aviso de sorteio), marca `drawWhatsappSentAt` ao confirmar entrega. */
  drawParticipantId?: string;
}

export interface WhatsappBatchJob {
  items: WhatsappMessageItem[];
}

export interface WhatsappBatchResult {
  sent: number;
  queued: number;
  failed: number;
}

/** Limite máximo de DelaySeconds aceito pelo Amazon SQS (15 minutos). */
const SQS_MAX_DELAY_SECONDS = 900;

/**
 * Sorteia um intervalo seguro (em segundos) entre `minSeconds` e `maxSeconds` (inclusive).
 * Mantém o valor dentro do limite do SQS (0..900s).
 */
export function pickBatchDelaySeconds(minSeconds: number, maxSeconds: number): number {
  const safeMin = Math.max(0, Math.min(SQS_MAX_DELAY_SECONDS, Math.floor(minSeconds)));
  const safeMax = Math.max(safeMin, Math.min(SQS_MAX_DELAY_SECONDS, Math.floor(maxSeconds)));
  if (safeMax === safeMin) return safeMin;
  return randomInt(safeMin, safeMax + 1);
}

/**
 * Publicador SQS para lotes de WhatsApp.
 * Cada mensagem carrega o restante do lote; o worker envia a primeira e reenfileira o restante
 * com `DelaySeconds` aleatório (20–60s), evitando bloqueio e sem travar a Lambda.
 */
export class SqsWhatsappQueue {
  constructor(
    private readonly client: SQSClient,
    private readonly queueUrl: string,
  ) {}

  async enqueue(job: WhatsappBatchJob, delaySeconds = 0): Promise<void> {
    const safeDelay = Math.max(0, Math.min(SQS_MAX_DELAY_SECONDS, Math.floor(delaySeconds)));
    await this.client.send(
      new SendMessageCommand({
        QueueUrl: this.queueUrl,
        MessageBody: JSON.stringify(job),
        DelaySeconds: safeDelay,
      }),
    );
  }
}
