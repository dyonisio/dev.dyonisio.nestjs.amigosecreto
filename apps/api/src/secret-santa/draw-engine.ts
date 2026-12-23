import { randomInt } from 'node:crypto';

export interface DrawExclusionRule {
  participantId: string;
  excludedParticipantId: string;
}

/**
 * Embaralha uma cópia do array usando Fisher-Yates (criptograficamente aleatório por padrão).
 */
function shuffle<T>(items: readonly T[], rng?: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng ? Math.floor(rng() * (i + 1)) : randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Resolve um sorteio de Amigo Secreto (derangement com restrições):
 *  - ninguém tira a si mesmo;
 *  - cada pessoa tira exatamente uma outra pessoa (bijeção);
 *  - nenhuma regra de exclusão (`participantId -> excludedParticipantId`) é violada.
 *
 * Usa backtracking aleatorizado com heurística MRV (escolhe primeiro quem tem menos opções
 * válidas), encontrando solução válida em milissegundos ou retornando `null` se for impossível.
 */
export function solveSecretSantaDraw(
  participantIds: readonly string[],
  exclusions: readonly DrawExclusionRule[] = [],
  rng?: () => number,
): Map<string, string> | null {
  const uniqueIds = [...new Set(participantIds)];
  if (uniqueIds.length < 3) return null;

  const blocked = new Map<string, Set<string>>();
  for (const id of uniqueIds) {
    blocked.set(id, new Set([id]));
  }
  for (const rule of exclusions) {
    blocked.get(rule.participantId)?.add(rule.excludedParticipantId);
  }

  // Lista embaralhada de candidatos permitidos por participante
  const candidates = new Map<string, string[]>();
  for (const id of uniqueIds) {
    const forbidden = blocked.get(id)!;
    const allowed = shuffle(
      uniqueIds.filter((target) => !forbidden.has(target)),
      rng,
    );
    if (allowed.length === 0) return null;
    candidates.set(id, allowed);
  }

  const assignment = new Map<string, string>();
  const usedReceivers = new Set<string>();
  const unassigned = new Set(uniqueIds);

  const pickNextGiver = (): { giver: string; options: string[] } | null => {
    let bestGiver: string | null = null;
    let bestOptions: string[] = [];

    for (const giver of unassigned) {
      const options = candidates.get(giver)!.filter((target) => !usedReceivers.has(target));
      if (options.length === 0) return null;
      if (bestGiver === null || options.length < bestOptions.length) {
        bestGiver = giver;
        bestOptions = options;
        if (options.length === 1) break;
      }
    }
    return bestGiver ? { giver: bestGiver, options: bestOptions } : null;
  };

  const backtrack = (): boolean => {
    if (unassigned.size === 0) return true;
    const next = pickNextGiver();
    if (!next) return false;

    const { giver, options } = next;
    unassigned.delete(giver);
    for (const receiver of options) {
      assignment.set(giver, receiver);
      usedReceivers.add(receiver);
      if (backtrack()) return true;
      assignment.delete(giver);
      usedReceivers.delete(receiver);
    }
    unassigned.add(giver);
    return false;
  };

  return backtrack() ? assignment : null;
}
