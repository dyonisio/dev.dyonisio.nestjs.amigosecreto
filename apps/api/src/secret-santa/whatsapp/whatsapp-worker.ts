import type { LoggerService } from '@nestjs/common';
import type { SQSBatchResponse, SQSRecord } from 'aws-lambda';
import type { WahaService } from '../waha.service';
import { pickBatchDelaySeconds, WhatsappBatchJob } from './whatsapp-queue';

export interface WhatsappRequeueTarget {
  enqueue(job: WhatsappBatchJob, delaySeconds?: number): Promise<void>;
}

/**
 * Processa registros da fila SQS de WhatsApp em lote:
 * 1. Envia a primeira mensagem (`head`) pelo WAHA.
 * 2. Se ainda houver mensagens restantes (`rest`), agenda o restante de volta na fila com
 *    um intervalo aleatório entre `minDelaySeconds` e `maxDelaySeconds` (padrão 20–60s).
 *
 * Se o envio de um destinatário específico falhar (ex.: número fora do ar), loga o aviso
 * e continua agendando o restante do lote para não bloquear os demais participantes.
 */
export async function processWhatsappRecords(
  records: SQSRecord[],
  waha: Pick<WahaService, 'sendText' | 'batchDelayRange'>,
  queue: WhatsappRequeueTarget,
  logger: LoggerService,
): Promise<SQSBatchResponse> {
  const batchItemFailures: SQSBatchResponse['batchItemFailures'] = [];
  const { minSeconds, maxSeconds } = waha.batchDelayRange;

  for (const record of records) {
    try {
      const job = JSON.parse(record.body) as Partial<WhatsappBatchJob>;
      const items = Array.isArray(job.items) ? job.items : [];
      if (items.length === 0) continue;

      const [head, ...rest] = items;
      const ok = await waha.sendText(head.chatId, head.text);
      if (!ok) {
        logger.warn(
          `Envio de WhatsApp em lote falhou para ${head.chatId}; seguindo para os ${rest.length} restantes`,
        );
      }

      if (rest.length > 0) {
        const delaySeconds = pickBatchDelaySeconds(minSeconds, maxSeconds);
        await queue.enqueue({ items: rest }, delaySeconds);
        logger.log(
          `Próxima mensagem de WhatsApp do lote agendada em ${delaySeconds}s (${rest.length} restante(s))`,
        );
      }
    } catch (error) {
      const attempt = Number(record.attributes?.ApproximateReceiveCount ?? 1);
      logger.error(
        `Falha ao processar lote de WhatsApp (messageId=${record.messageId}, tentativa ${attempt}): ${(error as Error).message}`,
        (error as Error).stack,
      );
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }

  return { batchItemFailures };
}
