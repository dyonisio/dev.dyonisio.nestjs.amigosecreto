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

export interface DrawAuditResult {
  valid: boolean;
  totalParticipants: number;
  assignedCount: number;
  uniqueReceiversCount: number;
  duplicateReceiversCount: number;
  unassignedCount: number;
  selfDrawsCount: number;
  ruleViolationsCount: number;
}

/**
 * Auditoria matemática sem spoiler do sorteio gravado no banco:
 * confirma que todos tiraram alguém, ninguém foi repetido, ninguém se tirou
 * e nenhuma família ou restrição foi violada — sem expor nenhum par.
 */
export function auditSecretSantaDraw(
  participants: readonly { id: string; assignedToId: string | null }[],
  exclusions: readonly DrawExclusionRule[] = [],
  familyGroups: readonly { participantIds: readonly string[] }[] = [],
): DrawAuditResult {
  const idSet = new Set(participants.map((p) => p.id));
  const forbiddenPairs = new Set<string>();
  for (const ex of exclusions) {
    forbiddenPairs.add(`${ex.participantId}->${ex.excludedParticipantId}`);
  }
  for (const fam of familyGroups) {
    const members = fam.participantIds.filter((pid) => idSet.has(pid));
    for (let i = 0; i < members.length; i++) {
      for (let j = 0; j < members.length; j++) {
        if (i !== j) forbiddenPairs.add(`${members[i]}->${members[j]}`);
      }
    }
  }

  const receiverCounts = new Map<string, number>();
  let assignedCount = 0;
  let unassignedCount = 0;
  let selfDrawsCount = 0;
  let ruleViolationsCount = 0;

  for (const p of participants) {
    const targetId = p.assignedToId;
    if (!targetId || !idSet.has(targetId)) {
      unassignedCount++;
      continue;
    }
    assignedCount++;
    receiverCounts.set(targetId, (receiverCounts.get(targetId) ?? 0) + 1);
    if (targetId === p.id) selfDrawsCount++;
    if (forbiddenPairs.has(`${p.id}->${targetId}`)) ruleViolationsCount++;
  }

  const uniqueReceiversCount = receiverCounts.size;
  let duplicateReceiversCount = 0;
  for (const count of receiverCounts.values()) {
    if (count > 1) duplicateReceiversCount += count - 1;
  }

  const totalParticipants = participants.length;
  const valid =
    totalParticipants >= 3 &&
    assignedCount === totalParticipants &&
    uniqueReceiversCount === totalParticipants &&
    duplicateReceiversCount === 0 &&
    unassignedCount === 0 &&
    selfDrawsCount === 0 &&
    ruleViolationsCount === 0;

  return {
    valid,
    totalParticipants,
    assignedCount,
    uniqueReceiversCount,
    duplicateReceiversCount,
    unassignedCount,
    selfDrawsCount,
    ruleViolationsCount,
  };
}
