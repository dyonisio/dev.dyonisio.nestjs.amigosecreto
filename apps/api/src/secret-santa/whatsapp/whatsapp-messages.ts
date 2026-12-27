import type { GiftPreferences } from '../secret-santa.types';

export interface DrawnWhatsappTarget {
  displayName: string;
  nickname: string | null;
  giftPreferences: GiftPreferences | null;
}

const PREFERENCE_LABELS: ReadonlyArray<{ key: keyof GiftPreferences; label: string }> = [
  { key: 'shoeSize', label: 'Numeração' },
  { key: 'style', label: 'Modelo / Estilo' },
  { key: 'favoriteColors', label: 'Cores favoritas' },
  { key: 'avoidColors', label: 'Cores a evitar' },
  { key: 'clothingSize', label: 'Tamanho de roupa' },
  { key: 'wishlist', label: 'Lista de desejos' },
  { key: 'links', label: 'Links' },
  { key: 'notes', label: 'Observações' },
];

/**
 * Monta a mensagem de sorteio no WhatsApp já revelando o amigo sorteado e todas as
 * preferências de presente preenchidas (numeração, modelo, cores, observações etc.),
 * para que a pessoa nem precise abrir o site se não quiser.
 */
export function buildDrawnWhatsappMessage(params: {
  groupName: string;
  giverName: string;
  target: DrawnWhatsappTarget | null;
  revealUrl: string;
}): string {
  const { groupName, giverName, target, revealUrl } = params;
  if (!target) {
    return (
      `🎉 *O sorteio de "${groupName}" já saiu!*\n\n` +
      `Oi, ${giverName}! Clique abaixo para abrir seu papelzin e descobrir quem você tirou (sigilo total!):\n${revealUrl}`
    );
  }

  const targetName = target.nickname
    ? `${target.displayName} (${target.nickname})`
    : target.displayName;

  const prefs = target.giftPreferences ?? {};
  const lines = PREFERENCE_LABELS.map(({ key, label }) => {
    const raw = prefs[key];
    const value = typeof raw === 'string' ? raw.trim() : '';
    return value ? `• ${label}: ${value}` : null;
  }).filter((line): line is string => line !== null);

  const suggestionNote =
    '💡 _Lembrando: o modelo e as cores são apenas uma sugestão pra ajudar na escolha, não é obrigação! Às vezes algum modelo sai mais caro — fique super à vontade dentro do seu orçamento; o importante é acertar a numeração e entrar na brincadeira!_ 😉';

  const prefsBlock =
    lines.length > 0
      ? `📋 *Preferências de presente:*\n${lines.join('\n')}\n\n${suggestionNote}\n\n💬 Quer mandar uma pergunta anônima ou marcar como comprado? Acesse seu papelzin:\n${revealUrl}`
      : `📋 *Preferências de presente:* ainda não preenchidas.\n\n💬 Você pode acompanhar atualizações ou mandar uma pergunta anônima pelo seu papelzin:\n${revealUrl}`;

  return (
    `🎉 *O sorteio de "${groupName}" já saiu!*\n\n` +
    `Oi, ${giverName}! Você tirou:\n` +
    `🎁 *${targetName}*\n\n` +
    prefsBlock
  );
}
