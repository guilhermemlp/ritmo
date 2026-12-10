/**
 * Motor do sync opcional (docs/backend-contracts.md §3, §5, §7). Sem UI.
 * Ordem a cada sincronização: pull (aplica o remoto com as regras de merge), depois push da fila.
 * O código de sincronização é o sal (base64). Ele vai junto com a frase para o segundo aparelho.
 */
import {
  db, markOutbox, withRemoteApply, type RecordType, type OutboxEntry,
} from '@/lib/db';
import type { CheckIn, Episode, Factor, Note, PauseRange, Settings } from '@/types';
import { KDF_ITERATIONS, deriveSyncKeys, newSalt, open, seal, type SyncKeys } from './crypto';
import { lwwWinner, mergeCheckIn, mergeSettings, pickSameSlotWinner, settingsPayload } from './merge';
import type { OutgoingRow, RemoteRow, SyncTransport } from './transport';

const CHUNK = 200;

export interface SyncReport { pulled: number; pushed: number }

export interface SyncSession {
  keys: SyncKeys;
  /** Código de sincronização (sal). Mostrar ao usuário para o segundo aparelho. */
  code: string;
}

/**
 * Liga o sync neste aparelho. Com `code`, entra num espaço existente (segundo aparelho).
 * Frase errada não dá erro: abre um espaço vazio, separado. Os dados locais não mudam.
 */
export async function enableSync(
  passphrase: string,
  transport: SyncTransport,
  code?: string,
  iterations: number = KDF_ITERATIONS,
): Promise<SyncSession> {
  const salt = code ?? (await db().syncMeta.get('config'))?.salt ?? newSalt();
  const keys = await deriveSyncKeys(passphrase, salt, iterations);
  await db().syncMeta.put({ key: 'config', enabled: true, salt, cursor: undefined });
  await queueAllLocal();
  await syncNow(keys, transport);
  return { keys, code: salt };
}

/** Desliga o sync neste aparelho. Os dados locais e o espaço na nuvem permanecem. */
export async function disableSync(): Promise<void> {
  await db().transaction('rw', [db().syncMeta, db().outbox], async () => {
    const cfg = await db().syncMeta.get('config');
    await db().syncMeta.put({ key: 'config', enabled: false, salt: cfg?.salt, cursor: undefined });
    await db().outbox.clear();
  });
}

/** Apaga o espelho na nuvem deste espaço. Não toca nos dados locais. */
export async function deleteRemoteSpace(keys: SyncKeys, transport: SyncTransport): Promise<void> {
  await transport.deleteAll(keys.ownerKey);
}

export async function syncNow(keys: SyncKeys, transport: SyncTransport): Promise<SyncReport> {
  const cfg = await db().syncMeta.get('config');
  if (!cfg?.enabled) throw new Error('O sync está desligado neste aparelho.');
  const rows = await transport.fetchSince(keys.ownerKey, cfg.cursor);
  let cursor = cfg.cursor;
  for (const row of rows) {
    await applyRemote(keys, row);
    if (!cursor || row.updatedAt > cursor) cursor = row.updatedAt;
  }
  const pushed = await pushOutbox(keys, transport);
  await db().syncMeta.update('config', { cursor });
  return { pulled: rows.length, pushed };
}

/* --------------------------------- envio ---------------------------------- */

async function queueAllLocal(): Promise<void> {
  const d = db();
  const now = new Date().toISOString();
  const groups: [{ toCollection: () => { primaryKeys: () => Promise<unknown[]> } }, RecordType][] = [
    [d.checkIns, 'checkIn'], [d.episodes, 'episode'], [d.notes, 'note'],
    [d.factors, 'factor'], [d.pauses, 'pause'], [d.settings, 'settings'],
  ];
  const entries: OutboxEntry[] = [];
  for (const [table, type] of groups) {
    for (const pk of await table.toCollection().primaryKeys()) entries.push({ key: `${type}:${String(pk)}`, queuedAt: now });
  }
  await d.outbox.bulkPut(entries);
}

async function localRecord(type: RecordType, id: string): Promise<unknown | undefined> {
  const d = db();
  switch (type) {
    case 'checkIn': return d.checkIns.get(id);
    case 'episode': return d.episodes.get(id);
    case 'note': return d.notes.get(id);
    case 'factor': return d.factors.get(id);
    case 'pause': return d.pauses.get(id);
    case 'settings': {
      const s = await d.settings.get('singleton');
      return s ? settingsPayload(s) : undefined;
    }
  }
}

async function pushOutbox(keys: SyncKeys, transport: SyncTransport): Promise<number> {
  const d = db();
  const entries = (await d.outbox.toArray()).sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
  let pushed = 0;
  for (let i = 0; i < entries.length; i += CHUNK) {
    const batch = entries.slice(i, i + CHUNK);
    const rows: OutgoingRow[] = [];
    for (const e of batch) {
      const sep = e.key.indexOf(':');
      const type = e.key.slice(0, sep) as RecordType;
      const id = e.key.slice(sep + 1);
      const value = await localRecord(type, id);
      if (value === undefined) {
        rows.push({ ownerKey: keys.ownerKey, recordType: type, recordId: id, deleted: true, iv: '', ciphertext: '' });
      } else {
        const sealed = await seal(keys, value, type, id);
        rows.push({ ownerKey: keys.ownerKey, recordType: type, recordId: id, deleted: false, ...sealed });
      }
    }
    await transport.upsert(rows);
    pushed += rows.length;
    // Só remove o que não foi alterado enquanto enviava.
    for (const e of batch) {
      const cur = await d.outbox.get(e.key);
      if (cur && cur.queuedAt === e.queuedAt) await d.outbox.delete(e.key);
    }
  }
  return pushed;
}

/* -------------------------------- recebimento ----------------------------- */

async function applyRemote(keys: SyncKeys, row: RemoteRow): Promise<void> {
  if (row.deleted) return applyTombstone(row);
  const value = await open<unknown>(keys, { iv: row.iv, ciphertext: row.ciphertext }, row.recordType, row.recordId);
  await withRemoteApply(() => mergeIntoLocal(row.recordType, row.recordId, value));
}

const PENDING = (type: RecordType, id: string): string => `${type}:${id}`;

async function mergeIntoLocal(type: RecordType, id: string, value: unknown): Promise<void> {
  const d = db();
  switch (type) {
    case 'checkIn': return mergeCheckInRemote(value as CheckIn);
    case 'settings': {
      const local = await d.settings.get('singleton');
      const remote = value as Settings;
      if (!local) return void (await d.settings.put(remote));
      if (await d.outbox.get(PENDING(type, id))) return; // alteração local ainda não enviada vence
      await d.settings.put(mergeSettings(local, remote));
      return;
    }
    case 'note': return lww(d.notes, value as Note, type, id);
    case 'episode': return replaceUnlessPending(d.episodes, value as Episode, type, id);
    case 'factor': return replaceUnlessPending(d.factors, value as Factor, type, id);
    case 'pause': return replaceUnlessPending(d.pauses, value as PauseRange, type, id);
  }
}

type Table<T> = { get: (k: string) => Promise<T | undefined>; put: (v: T) => Promise<unknown> };

async function lww<T extends { id: string; updatedAt: string }>(table: Table<T>, remote: T, type: RecordType, id: string): Promise<void> {
  const local = await table.get(id);
  if (!local) return void (await table.put(remote));
  if (lwwWinner(local, remote) === 'remote') await table.put(remote);
  else await markOutbox(PENDING(type, id));
}

/** Registros sem `updatedAt`: o remoto substitui, salvo se houver alteração local pendente. */
async function replaceUnlessPending<T extends { id: string }>(table: Table<T>, remote: T, type: RecordType, id: string): Promise<void> {
  if (await db().outbox.get(PENDING(type, id))) return;
  await table.put(remote);
}

async function mergeCheckInRemote(remote: CheckIn): Promise<void> {
  const d = db();
  const byId = await d.checkIns.get(remote.id);
  if (byId) {
    const merged = mergeCheckIn(byId, remote);
    await d.checkIns.put(merged);
    if (JSON.stringify(merged) !== JSON.stringify(remote)) await markOutbox(PENDING('checkIn', merged.id));
    return;
  }
  const sameSlot = await d.checkIns.where('[date+slot]').equals([remote.date, remote.slot]).first();
  if (!sameSlot) {
    await d.checkIns.put(remote);
    return;
  }
  // Dois aparelhos criaram o mesmo (data, slot) com ids diferentes: fica um só.
  const { keep, drop } = pickSameSlotWinner(remote, sameSlot);
  const merged = mergeCheckIn(keep, drop);
  await d.checkIns.delete(drop.id);
  await d.checkIns.put(merged);
  await markOutbox(PENDING('checkIn', merged.id));
  await markOutbox(PENDING('checkIn', drop.id)); // envia o tombstone do id descartado
}

async function applyTombstone(row: RemoteRow): Promise<void> {
  const d = db();
  const key = PENDING(row.recordType, row.recordId);
  if (row.recordType === 'settings') return; // configurações não são apagadas por sync
  const table = tableFor(row.recordType);
  const local = (await table.get(row.recordId)) as { updatedAt?: string } | undefined;
  if (!local) return;
  if (await d.outbox.get(key)) return; // edição local pendente: envia de volta em vez de apagar
  if (local.updatedAt && local.updatedAt > row.updatedAt) return; // edição local posterior ao apagamento
  await withRemoteApply(() => table.delete(row.recordId));
}

function tableFor(type: RecordType): { get: (k: string) => Promise<unknown>; delete: (k: string) => Promise<void> } {
  const d = db();
  switch (type) {
    case 'checkIn': return d.checkIns;
    case 'episode': return d.episodes;
    case 'note': return d.notes;
    case 'factor': return d.factors;
    case 'pause': return d.pauses;
    case 'settings': return d.settings as unknown as { get: (k: string) => Promise<unknown>; delete: (k: string) => Promise<void> };
  }
}
