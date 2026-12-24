import {
  canonicalPhoneKey,
  extractDigitsPhone,
  extractSenderPhoneFromWahaPayload,
} from './phone-normalizer';

describe('phone-normalizer', () => {
  it('gera a mesma chave canônica para todos os formatos brasileiros (com/sem +55 e 9º dígito)', () => {
    const expected = '551597983946';
    expect(canonicalPhoneKey('15997983946')).toBe(expected);
    expect(canonicalPhoneKey('+55 (15) 99798-3946')).toBe(expected);
    expect(canonicalPhoneKey('015 99798-3946')).toBe(expected);
    expect(canonicalPhoneKey('5515997983946@c.us')).toBe(expected);
    expect(canonicalPhoneKey('551597983946@c.us')).toBe(expected);
    expect(canonicalPhoneKey('5515997983946@s.whatsapp.net')).toBe(expected);
    expect(canonicalPhoneKey('1597983946')).toBe(expected);
  });

  it('preserva números internacionais e ignora LIDs, grupos e entradas inválidas', () => {
    expect(canonicalPhoneKey('+1 (555) 123-4567')).toBe('15551234567');
    expect(canonicalPhoneKey('55075254874256@lid')).toBeNull();
    expect(canonicalPhoneKey('1203630123456@g.us')).toBeNull();
    expect(canonicalPhoneKey('12345')).toBeNull();
    expect(canonicalPhoneKey('   ')).toBeNull();
    expect(canonicalPhoneKey(null)).toBeNull();
  });

  it('extractDigitsPhone retorna dígitos com DDI 55 para números BR', () => {
    expect(extractDigitsPhone('(15) 99798-3946')).toBe('5515997983946');
    expect(extractDigitsPhone('5515997983946@c.us')).toBe('5515997983946');
    expect(extractDigitsPhone('55075254874256@lid')).toBeNull();
    expect(extractDigitsPhone(undefined)).toBeNull();
  });

  it('extractSenderPhoneFromWahaPayload encontra telefone em @c.us ou em SenderAlt quando from é @lid', () => {
    expect(
      extractSenderPhoneFromWahaPayload({
        from: '5515997983946@c.us',
      }),
    ).toBe('5515997983946');

    expect(
      extractSenderPhoneFromWahaPayload({
        from: '55075254874256@lid',
        _data: { Info: { SenderAlt: '5515997983946@s.whatsapp.net' } },
      }),
    ).toBe('5515997983946');

    expect(
      extractSenderPhoneFromWahaPayload({
        from: '55075254874256@lid',
      }),
    ).toBeNull();
  });
});
