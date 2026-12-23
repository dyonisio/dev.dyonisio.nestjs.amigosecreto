import { auditSecretSantaDraw, solveSecretSantaDraw } from './draw-engine';
import { defaultGiftFieldsForTheme, isGiftInfoComplete } from './secret-santa.types';

describe('draw-engine', () => {
  it('retorna null com menos de 3 participantes', () => {
    expect(solveSecretSantaDraw([])).toBeNull();
    expect(solveSecretSantaDraw(['a'])).toBeNull();
    expect(solveSecretSantaDraw(['a', 'b'])).toBeNull();
    expect(solveSecretSantaDraw(['a', 'a', 'b'])).toBeNull();
  });

  it('gera um derangement válido (bijeção sem auto-sorteio)', () => {
    const ids = ['ana', 'bia', 'carlos', 'duda', 'edu'];
    const result = solveSecretSantaDraw(ids);

    expect(result).not.toBeNull();
    expect(result!.size).toBe(ids.length);
    const receivers = new Set<string>();
    for (const giver of ids) {
      const receiver = result!.get(giver);
      expect(receiver).toBeDefined();
      expect(receiver).not.toBe(giver);
      receivers.add(receiver!);
    }
    expect(receivers.size).toBe(ids.length);
  });

  it('respeita restrições de exclusão (ex.: casais que não podem se tirar)', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const exclusions = [
      { participantId: 'a', excludedParticipantId: 'b' },
      { participantId: 'b', excludedParticipantId: 'a' },
      { participantId: 'c', excludedParticipantId: 'd' },
      { participantId: 'd', excludedParticipantId: 'c' },
    ];

    for (let i = 0; i < 20; i++) {
      const result = solveSecretSantaDraw(ids, exclusions);
      expect(result).not.toBeNull();
      expect(result!.get('a')).not.toBe('b');
      expect(result!.get('b')).not.toBe('a');
      expect(result!.get('c')).not.toBe('d');
      expect(result!.get('d')).not.toBe('c');
    }
  });

  it('retorna null quando as exclusões tornam o sorteio impossível', () => {
    const ids = ['a', 'b', 'c'];
    // "a" não pode tirar ninguém
    expect(
      solveSecretSantaDraw(ids, [
        { participantId: 'a', excludedParticipantId: 'b' },
        { participantId: 'a', excludedParticipantId: 'c' },
      ]),
    ).toBeNull();

    // "a" e "b" só podem tirar "c" -> impossível
    expect(
      solveSecretSantaDraw(ids, [
        { participantId: 'a', excludedParticipantId: 'b' },
        { participantId: 'b', excludedParticipantId: 'a' },
      ]),
    ).toBeNull();
  });

  it('suporta backtracking com rng determinístico em grafo apertado', () => {
    const ids = ['a', 'b', 'c', 'd'];
    // Exige backtracking: a->b/c, b->c, c->d, d->a
    const exclusions = [
      { participantId: 'a', excludedParticipantId: 'd' },
      { participantId: 'b', excludedParticipantId: 'a' },
      { participantId: 'b', excludedParticipantId: 'd' },
      { participantId: 'c', excludedParticipantId: 'a' },
      { participantId: 'c', excludedParticipantId: 'b' },
    ];
    const result = solveSecretSantaDraw(ids, exclusions, () => 0);
    expect(result).not.toBeNull();
    expect(result!.get('a')).toBe('b');
    expect(result!.get('b')).toBe('c');
    expect(result!.get('c')).toBe('d');
    expect(result!.get('d')).toBe('a');
  });

  it('auditSecretSantaDraw valida sorteio íntegro e detecta duplicados, auto-sorteio, sem par e violações', () => {
    const ok = auditSecretSantaDraw(
      [
        { id: 'a', assignedToId: 'b' },
        { id: 'b', assignedToId: 'c' },
        { id: 'c', assignedToId: 'a' },
      ],
      [{ participantId: 'a', excludedParticipantId: 'c' }],
      [{ participantIds: ['b', 'a'] }],
    );
    expect(ok).toEqual({
      valid: false, // b -> a está bloqueado? não, b -> c ok, mas a -> b viola família [b, a]!
      totalParticipants: 3,
      assignedCount: 3,
      uniqueReceiversCount: 3,
      duplicateReceiversCount: 0,
      unassignedCount: 0,
      selfDrawsCount: 0,
      ruleViolationsCount: 1,
    });

    const clean = auditSecretSantaDraw(
      [
        { id: 'a', assignedToId: 'b' },
        { id: 'b', assignedToId: 'c' },
        { id: 'c', assignedToId: 'd' },
        { id: 'd', assignedToId: 'a' },
      ],
      [{ participantId: 'a', excludedParticipantId: 'c' }],
      [{ participantIds: ['a', 'c'] }],
    );
    expect(clean.valid).toBe(true);

    const broken = auditSecretSantaDraw([
      { id: 'a', assignedToId: 'a' }, // auto-sorteio
      { id: 'b', assignedToId: 'a' }, // duplicado (a tirado 2x)
      { id: 'c', assignedToId: null }, // sem par
    ]);
    expect(broken).toEqual({
      valid: false,
      totalParticipants: 3,
      assignedCount: 2,
      uniqueReceiversCount: 1,
      duplicateReceiversCount: 1,
      unassignedCount: 1,
      selfDrawsCount: 1,
      ruleViolationsCount: 0,
    });
  });
});

describe('secret-santa.types', () => {
  it('verifica completude dos dados de presente para Amigo Havaiana e modo custom', () => {
    const havaianas = defaultGiftFieldsForTheme('havaianas');
    expect(isGiftInfoComplete(null, havaianas)).toBe(false);
    expect(isGiftInfoComplete({ favoriteColors: 'Azul' }, havaianas)).toBe(false);
    expect(isGiftInfoComplete({ shoeSize: '39/40' }, havaianas)).toBe(true);

    const custom = defaultGiftFieldsForTheme('custom');
    expect(isGiftInfoComplete({}, custom)).toBe(false);
    expect(isGiftInfoComplete({ notes: 'Gosto de café' }, custom)).toBe(true);
  });
});
