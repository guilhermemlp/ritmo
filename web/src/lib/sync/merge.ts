/**
 * Regras de resolução de conflito do sync (docs/backend-contracts.md §5). Funções puras.
 */
import type { BlockAnswers, BlockKey, CheckIn, Settings } from '@/types';

const newerFirst = (a: string | undefined, b: string | undefined): number => (b ?? '').localeCompare(a ?? '');

/**
 * Mescla dois registros que representam o mesmo check-in (mesmo id, ou mesmo data+slot).
 * `keep` define id, data, slot e createdAt. Blocos: campo a campo, o mais recente vence.
 * Status: `complete` se qualquer um estiver completo.
 */
export function mergeCheckIn(keep: CheckIn, other: CheckIn): CheckIn {
  const [older, newer] = keep.updatedAt <= other.updatedAt ? [keep, other] : [other, keep];
  const answers: BlockAnswers = {};
  const keys = new Set<BlockKey>([...(Object.keys(keep.answers) as BlockKey[]), ...(Object.keys(other.answers) as BlockKey[])]);
  for (const k of keys) {
    const merged = { ...(older.answers[k] ?? {}), ...(newer.answers[k] ?? {}) };
    (answers as Record<string, unknown>)[k] = merged;
  }
  const createdAt = keep.createdAt <= other.createdAt ? keep.createdAt : other.createdAt;
  const updatedAt = keep.updatedAt >= other.updatedAt ? keep.updatedAt : other.updatedAt;
  const complete = keep.status === 'complete' || other.status === 'complete';
  const durationSec = newer.durationSec ?? older.durationSec;
  return {
    id: keep.id, date: keep.date, slot: keep.slot,
    status: complete ? 'complete' : 'draft',
    createdAt, updatedAt, answers,
    ...(durationSec !== undefined ? { durationSec } : {}),
  };
}

/** JSON com as chaves em ordem fixa: o `jsonb` do Postgres devolve as chaves em outra ordem. */
const canonical = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(canonical);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical((v as Record<string, unknown>)[k])]));
};

/** Mesmo conteúdo, qualquer que seja a ordem das chaves. */
export function sameRecord(a: unknown, b: unknown): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

/** Escolhe o registro que fica quando dois check-ins distintos ocupam o mesmo (data, slot). */
export function pickSameSlotWinner(a: CheckIn, b: CheckIn): { keep: CheckIn; drop: CheckIn } {
  const sorted = [a, b].sort((x, y) => x.createdAt.localeCompare(y.createdAt) || x.id.localeCompare(y.id));
  return { keep: sorted[0]!, drop: sorted[1]! };
}

/** Notas e outros registros com `updatedAt`: o mais recente vence (empate: remoto). */
export function lwwWinner<T extends { updatedAt?: string }>(local: T, remote: T): 'local' | 'remote' {
  return newerFirst(local.updatedAt, remote.updatedAt) >= 0 ? 'remote' : 'local';
}

/** Configurações: o remoto vence, exceto o que é só deste aparelho (onboarding, versão do esquema). */
export function mergeSettings(local: Settings, remote: Settings): Settings {
  return { ...remote, id: 'singleton', schemaVersion: local.schemaVersion, onboardingDone: local.onboardingDone };
}
