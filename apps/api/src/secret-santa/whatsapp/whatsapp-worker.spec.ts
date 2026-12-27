import type { LoggerService } from '@nestjs/common';
import type { SQSRecord } from 'aws-lambda';
import { pickBatchDelaySeconds, SqsWhatsappQueue } from './whatsapp-queue';
import { processWhatsappRecords } from './whatsapp-worker';

function makeRecord(id: string, body: string, receiveCount = '1'): SQSRecord {
  return {
    messageId: id,
    body,
    attributes: { ApproximateReceiveCount: receiveCount },
  } as unknown as SQSRecord;
}

describe('whatsapp-queue & whatsapp-worker', () => {
  it('pickBatchDelaySeconds respeita os limites 20–60s e o teto do SQS (900s)', () => {
    for (let i = 0; i < 30; i++) {
      const delay = pickBatchDelaySeconds(20, 60);
      expect(delay).toBeGreaterThanOrEqual(20);
      expect(delay).toBeLessThanOrEqual(60);
    }
    expect(pickBatchDelaySeconds(30, 30)).toBe(30);
    expect(pickBatchDelaySeconds(-10, 0)).toBe(0);
    expect(pickBatchDelaySeconds(1000, 1200)).toBe(900);
  });

  it('SqsWhatsappQueue envia SendMessageCommand com DelaySeconds clamped', async () => {
    const send = jest.fn().mockResolvedValue({});
    const queue = new SqsWhatsappQueue({ send } as never, 'https://sqs.example/wa');

    await queue.enqueue({ items: [{ chatId: '1@c.us', text: 'Oi' }] }, 42);
    expect(send).toHaveBeenCalledTimes(1);
    const cmd = send.mock.calls[0][0];
    expect(cmd.input).toEqual({
      QueueUrl: 'https://sqs.example/wa',
      MessageBody: JSON.stringify({ items: [{ chatId: '1@c.us', text: 'Oi' }] }),
      DelaySeconds: 42,
    });

    await queue.enqueue({ items: [] });
    expect(send.mock.calls[1][0].input.DelaySeconds).toBe(0);
  });

  it('envia a 1ª mensagem do lote e reenfileira o restante com delay entre 20s e 60s', async () => {
    const sendText = jest.fn().mockResolvedValue(true);
    const enqueue = jest.fn().mockResolvedValue(undefined);
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as LoggerService;

    const result = await processWhatsappRecords(
      [
        makeRecord(
          'm1',
          JSON.stringify({
            items: [
              { chatId: '1@c.us', text: 'Msg 1' },
              { chatId: '2@c.us', text: 'Msg 2' },
              { chatId: '3@c.us', text: 'Msg 3' },
            ],
          }),
        ),
      ],
      { sendText, batchDelayRange: { minSeconds: 20, maxSeconds: 60 } },
      { enqueue },
      logger,
    );

    expect(result.batchItemFailures).toEqual([]);
    expect(sendText).toHaveBeenCalledWith('1@c.us', 'Msg 1');
    expect(enqueue).toHaveBeenCalledTimes(1);
    const [requeuedJob, delay] = enqueue.mock.calls[0];
    expect(requeuedJob).toEqual({
      items: [
        { chatId: '2@c.us', text: 'Msg 2' },
        { chatId: '3@c.us', text: 'Msg 3' },
      ],
    });
    expect(delay).toBeGreaterThanOrEqual(20);
    expect(delay).toBeLessThanOrEqual(60);
  });

  it('continua o lote mesmo quando um número falha, ignora vazio e reporta JSON inválido', async () => {
    const sendText = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const enqueue = jest.fn().mockResolvedValue(undefined);
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as LoggerService;

    const result = await processWhatsappRecords(
      [
        makeRecord('empty', JSON.stringify({ items: [] })),
        makeRecord(
          'partial-fail',
          JSON.stringify({
            items: [
              { chatId: 'bad@c.us', text: 'Falha' },
              { chatId: 'ok@c.us', text: 'Próximo' },
            ],
          }),
        ),
        makeRecord('last', JSON.stringify({ items: [{ chatId: 'last@c.us', text: 'Último' }] })),
        makeRecord('broken', '{invalid-json', '2'),
        { messageId: 'broken-no-attr', body: '{bad' } as unknown as SQSRecord,
      ],
      { sendText, batchDelayRange: { minSeconds: 25, maxSeconds: 25 } },
      { enqueue },
      logger,
    );

    expect(sendText).toHaveBeenCalledTimes(2);
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith({ items: [{ chatId: 'ok@c.us', text: 'Próximo' }] }, 25);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(result.batchItemFailures).toEqual([
      { itemIdentifier: 'broken' },
      { itemIdentifier: 'broken-no-attr' },
    ]);
  });

  it('invoca onDelivered quando a mensagem é entregue e não trava a fila se onDelivered falhar', async () => {
    const sendText = jest.fn().mockResolvedValue(true);
    const enqueue = jest.fn().mockResolvedValue(undefined);
    const onDelivered = jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('db offline'));
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as LoggerService;

    const result = await processWhatsappRecords(
      [
        makeRecord(
          'ok-1',
          JSON.stringify({
            items: [
              { chatId: '1@c.us', text: 'A', drawParticipantId: 'p1' },
              { chatId: '2@c.us', text: 'B', drawParticipantId: 'p2' },
            ],
          }),
        ),
        makeRecord(
          'ok-2',
          JSON.stringify({
            items: [{ chatId: '3@c.us', text: 'C', drawParticipantId: 'p3' }],
          }),
        ),
      ],
      { sendText, batchDelayRange: { minSeconds: 20, maxSeconds: 20 } },
      { enqueue },
      logger,
      onDelivered,
    );

    expect(result.batchItemFailures).toEqual([]);
    expect(onDelivered).toHaveBeenCalledTimes(2);
    expect(onDelivered).toHaveBeenNthCalledWith(1, {
      chatId: '1@c.us',
      text: 'A',
      drawParticipantId: 'p1',
    });
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('db offline'));
  });
});
