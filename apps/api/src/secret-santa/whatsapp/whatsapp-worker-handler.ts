/**
 * Entrypoint da Lambda `whatsappWorker` (gatilho: fila SQS de envios em lote de WhatsApp).
 * Envia 1 mensagem por execução e reenfileira o restante com DelaySeconds aleatório (20–60s).
 */
import { INestApplicationContext, Logger as NestLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Handler, SQSBatchResponse, SQSEvent } from 'aws-lambda';
import { Logger } from 'nestjs-pino';
import { DataSource } from 'typeorm';
import { WahaService } from '../waha.service';
import { processWhatsappRecords } from './whatsapp-worker';
import { WhatsappWorkerModule } from './whatsapp-worker.module';

let app: Promise<INestApplicationContext> | undefined;

async function bootstrap(): Promise<INestApplicationContext> {
  const context = await NestFactory.createApplicationContext(WhatsappWorkerModule, {
    bufferLogs: true,
  });
  context.useLogger(context.get(Logger));
  return context;
}

export const handler: Handler<SQSEvent, SQSBatchResponse> = async (event) => {
  app ??= bootstrap().catch((err) => {
    app = undefined;
    throw err;
  });
  const context = await app;
  const waha = context.get(WahaService);
  const dataSource = context.get(DataSource);
  const queue = waha.getSqsQueue();
  if (!queue) {
    throw new Error('WAHA_QUEUE_URL não configurada para o whatsappWorker');
  }
  return processWhatsappRecords(
    event.Records,
    waha,
    queue,
    new NestLogger('WhatsappWorker'),
    async (item) => {
      if (!item.drawParticipantId) return;
      await dataSource.query(
        'UPDATE "secret_santa_participants" SET "drawWhatsappSentAt" = $1 WHERE "id" = $2',
        [new Date(), item.drawParticipantId],
      );
    },
  );
};
