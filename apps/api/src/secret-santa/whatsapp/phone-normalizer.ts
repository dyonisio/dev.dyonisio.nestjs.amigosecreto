/**
 * Normaliza telefones brasileiros e internacionais em uma chave canônica estável para cruzar
 * números digitados no site com o remetente entregue pelo WAHA (resolvendo +55, formatação
 * e a diferença histórica do 9º dígito no WhatsApp Brasil).
 *
 * Exemplos que geram a mesma chave `551597983946`:
 * - `15997983946`
 * - `+55 (15) 99798-3946`
 * - `015 99798-3946`
 * - `5515997983946@c.us`
 * - `551597983946@c.us`
 */
export function canonicalPhoneKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // JIDs que não representam telefone (@lid, @g.us, @broadcast, @newsletter)
  if (
    trimmed.includes('@') &&
    !trimmed.toLowerCase().endsWith('@c.us') &&
    !trimmed.toLowerCase().endsWith('@s.whatsapp.net')
  ) {
    return null;
  }

  const withoutDomain = trimmed.split('@')[0].trim();
  const hasExplicitPlus = withoutDomain.startsWith('+');
  let digits = withoutDomain.replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length < 10 || digits.length > 15) return null;

  // Celular/fixo brasileiro digitado sem DDI (DDD + 8 ou 9 dígitos, sem "+" internacional)
  if (!hasExplicitPlus && (digits.length === 10 || digits.length === 11)) {
    digits = `55${digits}`;
  }

  // Brasil com 9º dígito (55 + DD + 9 + 8 dígitos = 13): remove o 9 para casar com JIDs de 12 ou 13 dígitos
  if (digits.startsWith('55') && digits.length === 13 && digits[4] === '9') {
    return `${digits.slice(0, 4)}${digits.slice(5)}`;
  }

  return digits;
}

/**
 * Extrai um telefone legível (apenas dígitos, com DDI 55 quando for BR) de um valor ou JID.
 */
export function extractDigitsPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (!canonicalPhoneKey(raw)) return null;
  const withoutDomain = raw.split('@')[0].trim();
  const hasExplicitPlus = withoutDomain.startsWith('+');
  let digits = withoutDomain.replace(/\D/g, '').replace(/^0+/, '');
  if (!hasExplicitPlus && (digits.length === 10 || digits.length === 11)) {
    digits = `55${digits}`;
  }
  return digits;
}

/**
 * Procura o número real do remetente em payloads do WAHA (GOWS/NOWEB/WEBJS),
 * inclusive quando `payload.from` vem no formato `@lid` e o número está em campos alternativos.
 */
export function extractSenderPhoneFromWahaPayload(payload: Record<string, unknown>): string | null {
  const data = (payload._data ?? {}) as Record<string, unknown>;
  const info = (data.Info ?? {}) as Record<string, unknown>;
  const candidates = [
    payload.from,
    payload.senderPn,
    payload.participant,
    info.SenderAlt,
    info.Sender,
    data.SenderAlt,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && canonicalPhoneKey(candidate)) {
      return extractDigitsPhone(candidate);
    }
  }
  return null;
}
