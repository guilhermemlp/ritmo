/**
 * Camada de dados local (contracts.md §3–§4). IndexedDB via Dexie, nada sai do aparelho.
 * Um check-in por (date, slot). Restauração valida TUDO antes de apagar qualquer coisa.
 */
import Dexie, { type Table } from 'dexie';
import { z } from 'zod';
import { todayLocal } from '@/lib/dates';
import type {
  BlockAnswers, BlockKey, CheckIn, DateRange, Episode, Factor, FactorKind, LocalDate, Note, PauseRange, Settings, Slot,
} from '@/types';

export const SCHEMA_VERSION = 1;
export const BACKUP_FORMAT_VERSION = 1;

export class RitmoError extends Error {
  constructor(public code: 'INCOMPLETE' | 'NOT_FOUND' | 'BACKUP_INVALID' | 'BACKUP_VERSION' | 'STORAGE_FAILED', message: string) {
    super(message);
    this.name = 'RitmoError';
  }
}

export class RitmoDB extends Dexie {
  checkIns!: Table<CheckIn, string>;
  episodes!: Table<Episode, string>;
  notes!: Table<Note, string>;
  factors!: Table<Factor, string>;
  pauses!: Table<PauseRange, string>;
  settings!: Table<Settings, string>;

  constructor(name = 'ritmo-db') {
    super(name);
    this.version(1).stores({
      checkIns: 'id, date, slot, status, [date+slot], updatedAt',
      episodes: 'id, date, occurredAt',
      notes: 'id, date, updatedAt, pinned',
      factors: 'id, kind, active',
      pauses: 'id, startDate, endDate',
      settings: 'id',
    });
  }
}

let instance: RitmoDB | undefined;
/** Instância única (lazy, só no navegador). Testes podem trocar com `useDb`. */
export function db(): RitmoDB {
  instance ??= new RitmoDB();
  return instance;
}
export function useDb(next: RitmoDB | undefined): void {
  instance = next;
}

const now = (): string => new Date().toISOString();
const id = (): string => crypto.randomUUID();

/* ------------------------------ configurações ----------------------------- */
export const DEFAULT_SETTINGS: Settings = {
  id: 'singleton', onboardingDone: false, schemaVersion: SCHEMA_VERSION,
  mode: 'essential', flowStyle: 'blocks',
  optionalBlocks: { impulsivity: true, routine: true, cycle: false },
  usesMedication: true,
  reminders: { morning: { enabled: true, time: '08:00' }, midday: { enabled: false, time: '14:00' }, evening: { enabled: true, time: '21:00' } },
  theme: 'system', fontScale: 1, motion: true,
  privacy: { discreet: false, autoLockMin: 1 },
  coping: [], showEpisodeInterval: false,
};

/** Só lê: sem registro, devolve os padrões. Nunca grava, pois roda dentro de transações de leitura (liveQuery). */
export async function getSettings(): Promise<Settings> {
  return (await db().settings.get('singleton')) ?? DEFAULT_SETTINGS;
}

export async function updateSettings(patch: Partial<Omit<Settings, 'id' | 'schemaVersion'>>): Promise<Settings> {
  const next: Settings = { ...(await getSettings()), ...patch };
  await db().settings.put(next);
  return next;
}

/* -------------------------------- check-ins ------------------------------- */
export const getCheckIn = (date: LocalDate, slot: Slot): Promise<CheckIn | undefined> =>
  db().checkIns.where('[date+slot]').equals([date, slot]).first();

export const listCheckIns = ({ from, to }: DateRange): Promise<CheckIn[]> =>
  db().checkIns.where('date').between(from, to, true, true).toArray();

/** Grava um bloco (mescla com o que já existe). Cria o check-in como rascunho se preciso. */
export async function saveBlock<K extends BlockKey>(
  date: LocalDate, slot: Slot, block: K, patch: NonNullable<BlockAnswers[K]>,
): Promise<CheckIn> {
  const existing = await getCheckIn(date, slot);
  const answers: BlockAnswers = { ...(existing?.answers ?? {}) };
  answers[block] = { ...(answers[block] ?? {}), ...patch } as BlockAnswers[K];
  const next: CheckIn = existing
    ? { ...existing, answers, updatedAt: now() }
    : { id: id(), date, slot, status: 'draft', createdAt: now(), updatedAt: now(), answers };
  await db().checkIns.put(next);
  return next;
}

export async function completeCheckIn(checkInId: string, durationSec: number): Promise<CheckIn> {
  const c = await db().checkIns.get(checkInId);
  if (!c) throw new RitmoError('NOT_FOUND', 'Check-in não encontrado.');
  const next: CheckIn = { ...c, status: 'complete', durationSec, updatedAt: now() };
  await db().checkIns.put(next);
  return next;
}

/* -------------------------------- episódios -------------------------------- */
export async function addEpisode(input: Omit<Episode, 'id' | 'date'>): Promise<Episode> {
  const ep: Episode = { ...input, id: id(), date: todayLocal(new Date(input.occurredAt)) };
  await db().episodes.put(ep);
  return ep;
}
export async function updateEpisode(episodeId: string, patch: Partial<Omit<Episode, 'id'>>): Promise<Episode> {
  const e = await db().episodes.get(episodeId);
  if (!e) throw new RitmoError('NOT_FOUND', 'Episódio não encontrado.');
  const next = { ...e, ...patch };
  await db().episodes.put(next);
  return next;
}
export const removeEpisode = (episodeId: string): Promise<void> => db().episodes.delete(episodeId);
export const listEpisodes = ({ from, to }: DateRange): Promise<Episode[]> =>
  db().episodes.where('date').between(from, to, true, true).toArray();

/* ---------------------------------- notas ---------------------------------- */
export async function upsertNote(input: Partial<Note> & { text: string }): Promise<Note> {
  const prev = input.id ? await db().notes.get(input.id) : undefined;
  const t = now();
  const note: Note = {
    id: prev?.id ?? input.id ?? id(), date: prev?.date ?? input.date ?? todayLocal(),
    createdAt: prev?.createdAt ?? t, updatedAt: t,
    title: input.title ?? prev?.title ?? '', text: input.text,
    mood: input.mood ?? prev?.mood, tags: input.tags ?? prev?.tags ?? [], pinned: input.pinned ?? prev?.pinned ?? false,
  };
  await db().notes.put(note);
  return note;
}
export const removeNote = (noteId: string): Promise<void> => db().notes.delete(noteId);

/** Fixadas primeiro, depois mais recentes. Busca em título e texto, sem acento nem caixa. */
export async function listNotes(q: { text?: string; tag?: string } = {}): Promise<Note[]> {
  const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const needle = q.text ? fold(q.text.trim()) : '';
  const all = await db().notes.toArray();
  return all
    .filter((n) => (!q.tag || n.tags.includes(q.tag)) && (!needle || fold(`${n.title} ${n.text}`).includes(needle)))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
}

/* ------------------------------ fatores e pausas --------------------------- */
export const listFactors = async (kind?: FactorKind): Promise<Factor[]> => {
  const all = await db().factors.toArray();
  return kind ? all.filter((f) => f.kind === kind) : all;
};
export async function addFactor(kind: FactorKind, label: string): Promise<Factor> {
  const f: Factor = { id: id(), kind, label: label.trim(), active: true };
  await db().factors.put(f);
  return f;
}
export async function toggleFactor(factorId: string): Promise<Factor> {
  const f = await db().factors.get(factorId);
  if (!f) throw new RitmoError('NOT_FOUND', 'Fator não encontrado.');
  const next = { ...f, active: !f.active };
  await db().factors.put(next);
  return next;
}
export async function startPause(from: LocalDate, to?: LocalDate): Promise<PauseRange> {
  const p: PauseRange = { id: id(), startDate: from, endDate: to, createdAt: now() };
  await db().pauses.put(p);
  return p;
}
export async function endPause(pauseId: string, endDate: LocalDate): Promise<void> {
  await db().pauses.update(pauseId, { endDate });
}
export const listPauses = (): Promise<PauseRange[]> => db().pauses.toArray();

/* ----------------------------------- CSV ---------------------------------- */
const SLOT_PT: Record<Slot, string> = { morning: 'manhã', midday: 'meio do dia', evening: 'noite' };
const yn = (v: boolean | undefined): string => (v === undefined ? '' : v ? 'sim' : 'não');
const esc = (v: string | number | undefined): string => {
  const s = v === undefined ? '' : String(v);
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const CSV_HEADER = [
  'data', 'tipo', 'status', 'humor', 'energia', 'agitacao', 'ansiedade', 'dormiu_as', 'acordou_as', 'descanso',
  'vel_pensamento', 'ruminacao', 'dificuldade_foco', 'iniciar_tarefas', 'sociabilidade', 'iniciativa', 'concluiu',
  'houve_episodio', 'medicacao', 'medicacao_hora', 'consumo', 'cafe_xicaras', 'ultima_cafeina', 'exercicio', 'estressor',
  'marcas', 'duracao_s',
] as const;

/** CSV de check-ins: UTF-8 com BOM, separador `;`, `\r\n`. Episódios e notas NÃO entram aqui. */
export async function exportCsv(range: DateRange): Promise<Blob> {
  const rows = (await listCheckIns(range)).sort((a, b) => a.date.localeCompare(b.date) || a.slot.localeCompare(b.slot));
  const lines = rows.map((c) => {
    const a = c.answers;
    return [
      c.date, SLOT_PT[c.slot], c.status === 'complete' ? 'completo' : 'rascunho', a.mood?.value, a.energy?.energy,
      a.energy?.agitation, a.energy?.anxiety, a.sleep?.bedtime, a.sleep?.wakeTime, a.sleep?.rest, a.cognition?.speed,
      a.cognition?.rumination, a.cognition?.focus, a.behavior?.initiation, a.behavior?.sociability, a.behavior?.initiative,
      a.behavior?.completion === 'yes' ? 'sim' : a.behavior?.completion === 'partial' ? 'em parte' : a.behavior?.completion === 'no' ? 'não' : '',
      yn(a.impulsivity?.had), yn(a.routine?.medTaken), a.routine?.medTime, (a.routine?.substances ?? []).join('|'),
      a.routine?.caffeineCups, a.routine?.lastCaffeine, yn(a.routine?.exercised), yn(a.routine?.stressor),
      (a.routine?.tags ?? []).join('|'), c.durationSec,
    ].map(esc).join(';');
  });
  return new Blob(['﻿', [CSV_HEADER.join(';'), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
}

/* --------------------------------- backup --------------------------------- */
const rel = z.number().int().min(1).max(5);
const slotZ = z.enum(['morning', 'midday', 'evening']);
const checkInZ = z.object({
  id: z.string().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), slot: slotZ, status: z.enum(['draft', 'complete']),
  createdAt: z.string(), updatedAt: z.string(), durationSec: z.number().optional(), answers: z.record(z.unknown()),
});
const episodeZ = z.object({
  id: z.string().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), occurredAt: z.string(), urgency: rel,
  before: z.array(z.string()), sought: z.string().optional(), outcome: z.enum(['completed', 'interrupted', 'not_completed']).optional(),
  after: z.string().optional(), noteId: z.string().optional(),
});
const noteZ = z.object({
  id: z.string().min(1), date: z.string(), createdAt: z.string(), updatedAt: z.string(), title: z.string(), text: z.string(),
  mood: rel.optional(), tags: z.array(z.string()), pinned: z.boolean(),
});
const factorZ = z.object({ id: z.string().min(1), kind: z.enum(['substance', 'trigger', 'activity', 'tag']), label: z.string(), active: z.boolean() });
const pauseZ = z.object({ id: z.string().min(1), startDate: z.string(), endDate: z.string().optional(), createdAt: z.string() });
const backupZ = z.object({
  app: z.literal('ritmo'), formatVersion: z.number().int(), schemaVersion: z.number().int(), exportedAt: z.string(),
  settings: z.object({ id: z.literal('singleton') }).passthrough(),
  checkIns: z.array(checkInZ), episodes: z.array(episodeZ), notes: z.array(noteZ), factors: z.array(factorZ), pauses: z.array(pauseZ),
});

export interface RestoreReport { checkIns: number; episodes: number; notes: number; factors: number; pauses: number }

export async function createBackup(): Promise<Blob> {
  const [settings, checkIns, episodes, notes, factors, pauses] = await Promise.all([
    getSettings(), db().checkIns.toArray(), db().episodes.toArray(), db().notes.toArray(), db().factors.toArray(), db().pauses.toArray(),
  ]);
  const payload = { app: 'ritmo', formatVersion: BACKUP_FORMAT_VERSION, schemaVersion: SCHEMA_VERSION, exportedAt: now(), settings, checkIns, episodes, notes, factors, pauses };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

/** Valida o arquivo inteiro ANTES de tocar no banco; depois substitui tudo numa transação. */
export async function restoreBackup(text: string): Promise<RestoreReport> {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new RitmoError('BACKUP_INVALID', 'Este arquivo não é um backup do Ritmo.'); }
  const head = z.object({ app: z.literal('ritmo'), formatVersion: z.number() }).safeParse(raw);
  if (!head.success) throw new RitmoError('BACKUP_INVALID', 'Este arquivo não é um backup do Ritmo.');
  if (head.data.formatVersion > BACKUP_FORMAT_VERSION) throw new RitmoError('BACKUP_VERSION', 'Este backup é de uma versão mais nova do Ritmo.');
  const parsed = backupZ.safeParse(raw);
  if (!parsed.success) throw new RitmoError('BACKUP_INVALID', 'O backup está incompleto ou danificado. Nada foi alterado.');
  const b = parsed.data;
  const d = db();
  await d.transaction('rw', [d.checkIns, d.episodes, d.notes, d.factors, d.pauses, d.settings], async () => {
    await Promise.all([d.checkIns.clear(), d.episodes.clear(), d.notes.clear(), d.factors.clear(), d.pauses.clear(), d.settings.clear()]);
    await d.checkIns.bulkPut(b.checkIns as unknown as CheckIn[]);
    await d.episodes.bulkPut(b.episodes as Episode[]);
    await d.notes.bulkPut(b.notes as Note[]);
    await d.factors.bulkPut(b.factors);
    await d.pauses.bulkPut(b.pauses);
    await d.settings.put({ ...DEFAULT_SETTINGS, ...(b.settings as unknown as Settings), id: 'singleton' });
  });
  return { checkIns: b.checkIns.length, episodes: b.episodes.length, notes: b.notes.length, factors: b.factors.length, pauses: b.pauses.length };
}

/** Apaga tudo e recria as configurações padrão. */
export async function wipeAll(): Promise<void> {
  const d = db();
  await d.transaction('rw', [d.checkIns, d.episodes, d.notes, d.factors, d.pauses, d.settings], async () => {
    await Promise.all([d.checkIns.clear(), d.episodes.clear(), d.notes.clear(), d.factors.clear(), d.pauses.clear(), d.settings.clear()]);
    await d.settings.put(DEFAULT_SETTINGS);
  });
}

/** Pede armazenamento persistente (evita limpeza automática do navegador). */
export async function persistStorage(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
