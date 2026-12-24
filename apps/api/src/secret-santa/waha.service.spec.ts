import { ConfigService } from '@nestjs/config';
import { WahaService } from './waha.service';

function makeService(values: Record<string, string> = {}) {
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
      }),
    );
    expect(await waha.sendText('5515@c.us', 'Falha HTTP')).toBe(false);
    expect(await waha.sendText('5515@c.us', 'Erro rede')).toBe(false);
  });
});
