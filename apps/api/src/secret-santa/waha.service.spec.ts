import { ConfigService } from '@nestjs/config';
import { WahaService } from './waha.service';

function makeService(values: Record<string, string | number | undefined> = {}) {
  const config = {
    get: <T>(key: string, fallback?: T): T =>
      key in values ? (values[key] as T) : (fallback as T),
  } as unknown as ConfigService;
  return new WahaService(config);
}

describe('WahaService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('gera e extrai códigos PAPEL-XXXXXX e monta link wa.me', () => {
    const waha = makeService({
      'waha.apiUrl': 'https://waha.example.com',
      'waha.apiKey': 'secret-key',
      'waha.botPhone': '+55 (15) 99191-3590',
    });

    expect(waha.isEnabled()).toBe(true);
    expect(waha.botPhone).toBe('5515991913590');

    const code = waha.generateOptInCode();
    expect(code).toMatch(/^PAPEL-[A-Z0-9]{6}$/);

    const prompt = waha.buildOptInPrompt(code, 'Amigo Havaiana');
    expect(prompt.whatsappUrl).toContain('https://wa.me/5515991913590?text=');
    expect(waha.extractOptInCode(prompt.messageText.toLowerCase())).toBe(code);
    expect(waha.extractOptInCode('mensagem sem código')).toBeNull();
    expect(waha.extractOptInCode(null)).toBeNull();
  });

  it('retorna null no link quando botPhone não está configurado e valida webhookSecret', () => {
    const waha = makeService({ 'waha.webhookSecret': 'my-hook-secret' });
    expect(waha.isEnabled()).toBe(false);
    expect(waha.botPhone).toBeNull();
    expect(waha.buildOptInPrompt('PAPEL-ABC123', 'Grupo').whatsappUrl).toBeNull();

    expect(waha.verifyWebhookSecret('my-hook-secret')).toBe(true);
    expect(waha.verifyWebhookSecret('wrong')).toBe(false);
    expect(waha.verifyWebhookSecret('my-hook-secreX')).toBe(false);
    expect(waha.verifyWebhookSecret(undefined)).toBe(false);

    const noSecret = makeService();
    expect(noSecret.verifyWebhookSecret('anything')).toBe(false);
  });

  it('envia texto via fetch quando ativo e trata erro/desativado sem quebrar', async () => {
    const disabled = makeService();
    expect(await disabled.sendText('5515999999999@c.us', 'Oi')).toBe(false);

    const waha = makeService({
      'waha.apiUrl': 'https://waha.example.com',
      'waha.apiKey': 'k1',
      'waha.session': 'default',
    });

    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ ok: true, status: 201 } as Response)
      .mockResolvedValueOnce({ ok: false, status: 500 } as Response)
      .mockRejectedValueOnce(new Error('network down'));

    expect(await waha.sendText('5515@c.us', 'Olá!')).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://waha.example.com/api/sendText',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'X-Api-Key': 'k1' }),
        body: JSON.stringify({
          session: 'default',
          chatId: '5515@c.us',
          text: 'Olá!',
          linkPreview: false,
        }),
      }),
    );
    expect(await waha.sendText('5515@c.us', 'Falha HTTP')).toBe(false);
    expect(await waha.sendText('5515@c.us', 'Erro rede')).toBe(false);
  });

  it('simula startTyping -> espera -> stopTyping antes de sendText e ignora falha de presença', async () => {
    jest.useFakeTimers();
    try {
      const waha = makeService({
        'waha.apiUrl': 'https://waha.example.com',
        'waha.apiKey': 'k1',
        'waha.session': 'default',
        'waha.typingMinMs': 1500,
        'waha.typingMaxMs': 2500,
      });

      const fetchMock = jest
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce({ ok: true, status: 200 } as Response) // startTyping
        .mockRejectedValueOnce(new Error('presence glitch')) // stopTyping falha silenciosamente
        .mockResolvedValueOnce({ ok: true, status: 201 } as Response); // sendText

      const sendPromise = waha.sendText('5515@c.us', 'Oi com digitando!');
      await jest.advanceTimersByTimeAsync(2500);
      expect(await sendPromise).toBe(true);

      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        'https://waha.example.com/api/startTyping',
        expect.objectContaining({ method: 'POST' }),
      );
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        'https://waha.example.com/api/stopTyping',
        expect.objectContaining({ method: 'POST' }),
      );
      expect(fetchMock).toHaveBeenNthCalledWith(
        3,
        'https://waha.example.com/api/sendText',
        expect.objectContaining({ method: 'POST' }),
      );

      // Também cobre min === max (sem randomInt)
      const fixedWaha = makeService({
        'waha.apiUrl': 'https://waha.example.com',
        'waha.apiKey': 'k1',
        'waha.typingMinMs': 1000,
        'waha.typingMaxMs': 1000,
      });
      fetchMock.mockResolvedValue({ ok: true, status: 200 } as Response);
      const p2 = fixedWaha.sendText('5515@c.us', 'Fixo');
      await jest.advanceTimersByTimeAsync(1000);
      expect(await p2).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('resolvePhoneFromLid consulta /api/{session}/lids/{lid} quando ativo e trata falhas', async () => {
    const disabled = makeService();
    expect(await disabled.resolvePhoneFromLid('123@lid')).toBeNull();

    const waha = makeService({
      'waha.apiUrl': 'https://waha.example.com',
      'waha.apiKey': 'k1',
      'waha.session': 'default',
    });
    expect(await waha.resolvePhoneFromLid('5515999@c.us')).toBeNull();

    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ pn: '5515997983946@c.us' }),
      } as Response)
      .mockResolvedValueOnce({ ok: false, status: 404 } as Response)
      .mockRejectedValueOnce(new Error('timeout'));

    expect(await waha.resolvePhoneFromLid('55075@lid')).toBe('5515997983946@c.us');
    expect(await waha.resolvePhoneFromLid('55075@lid')).toBeNull();
    expect(await waha.resolvePhoneFromLid('55075@lid')).toBeNull();
  });

  it('resolveChatIdForPhone consulta check-exists no WAHA e faz fallback seguro', async () => {
    const disabled = makeService();
    expect(await disabled.resolveChatIdForPhone('5515997983946')).toEqual({
      exists: true,
      chatId: '5515997983946@c.us',
    });

    const waha = makeService({
      'waha.apiUrl': 'https://waha.example.com',
      'waha.apiKey': 'k1',
      'waha.session': 'default',
    });

    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ numberExists: true, chatId: '551597983946@c.us' }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ numberExists: true }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ numberExists: false }),
      } as Response)
      .mockResolvedValueOnce({ ok: false, status: 500 } as Response)
      .mockRejectedValueOnce(new Error('timeout'));

    expect(await waha.resolveChatIdForPhone('5515997983946')).toEqual({
      exists: true,
      chatId: '551597983946@c.us',
    });
    expect(await waha.resolveChatIdForPhone('5515997983946')).toEqual({
      exists: true,
      chatId: '5515997983946@c.us',
    });
    expect(await waha.resolveChatIdForPhone('5515999999999')).toEqual({
      exists: false,
      chatId: null,
    });
    expect(await waha.resolveChatIdForPhone('5515997983946')).toEqual({
      exists: true,
      chatId: '5515997983946@c.us',
    });
    expect(await waha.resolveChatIdForPhone('5515997983946')).toEqual({
      exists: true,
      chatId: '5515997983946@c.us',
    });
  });

  it('sendBatch envia mensagem única na hora e enfileira lote no SQS quando configurado', async () => {
    const disabled = makeService();
    expect(await disabled.sendBatch([])).toEqual({ sent: 0, queued: 0, failed: 0 });
    expect(await disabled.sendBatch([{ chatId: '1@c.us', text: 'Oi' }])).toEqual({
      sent: 0,
      queued: 0,
      failed: 1,
    });

    const waha = makeService({
      'waha.apiUrl': 'https://waha.example.com',
      'waha.apiKey': 'k1',
      'waha.queueUrl': 'https://sqs.us-east-2.amazonaws.com/123/wa',
      'waha.sqsRegion': 'us-east-2',
    });

    const sendTextSpy = jest
      .spyOn(waha, 'sendText')
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    // Mensagem única: sempre imediata, mesmo com SQS configurado
    expect(await waha.sendBatch([{ chatId: '1@c.us', text: 'Única' }])).toEqual({
      sent: 1,
      queued: 0,
      failed: 0,
    });
    expect(await waha.sendBatch([{ chatId: '1@c.us', text: 'Falha' }])).toEqual({
      sent: 0,
      queued: 0,
      failed: 1,
    });
    expect(sendTextSpy).toHaveBeenCalledTimes(2);

    // Lote (2+): publica na fila SQS (e lida com falha de enfileiramento)
    const sqsQueue = waha.getSqsQueue();
    expect(sqsQueue).not.toBeNull();
    expect(waha.getSqsQueue()).toBe(sqsQueue); // cached
    const enqueueSpy = jest
      .spyOn(sqsQueue!, 'enqueue')
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('sqs down'));

    const batch = [
      { chatId: '1@c.us', text: 'A' },
      { chatId: '2@c.us', text: 'B' },
    ];
    expect(await waha.sendBatch(batch)).toEqual({ sent: 0, queued: 2, failed: 0 });
    expect(enqueueSpy).toHaveBeenCalledWith({ items: batch }, 0);
    expect(await waha.sendBatch(batch)).toEqual({ sent: 0, queued: 0, failed: 2 });
  });

  it('sendBatch usa fila temporizada local (20–60s) sem SQS e limpa timer no destroy', async () => {
    jest.useFakeTimers();
    try {
      const waha = makeService({
        'waha.apiUrl': 'https://waha.example.com',
        'waha.apiKey': 'k1',
        'waha.batchMinDelaySeconds': 20,
        'waha.batchMaxDelaySeconds': 20,
      });
      expect(waha.getSqsQueue()).toBeNull();

      const sendTextSpy = jest.spyOn(waha, 'sendText').mockResolvedValue(true);

      const res = await waha.sendBatch([
        { chatId: '1@c.us', text: 'Primeira' },
        { chatId: '2@c.us', text: 'Segunda' },
        { chatId: '3@c.us', text: 'Terceira' },
      ]);
      expect(res).toEqual({ sent: 0, queued: 3, failed: 0 });

      // 1ª sai imediatamente; 2ª só depois de 20s
      await Promise.resolve();
      expect(sendTextSpy).toHaveBeenCalledTimes(1);
      expect(sendTextSpy).toHaveBeenCalledWith('1@c.us', 'Primeira');

      await jest.advanceTimersByTimeAsync(19_000);
      expect(sendTextSpy).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(1_000);
      expect(sendTextSpy).toHaveBeenCalledTimes(2);
      expect(sendTextSpy).toHaveBeenLastCalledWith('2@c.us', 'Segunda');

      // Destroy cancela timer pendente antes da 3ª
      waha.onModuleDestroy();
      await jest.advanceTimersByTimeAsync(60_000);
      expect(sendTextSpy).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('sendBatch envia inline quando sem SQS e maxDelaySeconds = 0 (modo teste)', async () => {
    const waha = makeService({
      'waha.apiUrl': 'https://waha.example.com',
      'waha.apiKey': 'k1',
      'waha.batchMinDelaySeconds': 0,
      'waha.batchMaxDelaySeconds': 0,
    });
    jest.spyOn(waha, 'sendText').mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const res = await waha.sendBatch([
      { chatId: '1@c.us', text: 'Ok' },
      { chatId: '2@c.us', text: 'Fail' },
    ]);
    expect(res).toEqual({ sent: 1, queued: 0, failed: 1 });
    waha.onModuleDestroy();
  });
});
