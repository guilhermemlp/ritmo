/**
 * Motor da conta (docs/backend-contracts.md). O aparelho continua sendo a fonte primária;
 * a conta guarda uma cópia de tudo e leva os registros para os outros aparelhos.
 * Cada rodada: lê o que mudou na conta (aplica com as regras de merge) e envia a fila local.
 */
import {
  db, markOutbox, withRemoteApply, type RecordType, type OutboxEntry,
} from '@/lib/db';
import type { CheckIn, Episode, Factor, Note, PauseRange, Settings } from '@/types';
import { lwwWinner, mergeCheckIn, mergeSettings, pickSameSlotWinner, settingsPayload } from './merge';
import type { OutgoingRow, RemoteRow, SyncTransport } from './transport';

const CHUNK = 200;

export interface SyncReport { pulled: number; pushed: number }

/**
 * Liga a conta neste aparelho, logo depois do login. Junta os dados do aparelho com os da conta:
 * nada é apagado. Se a conta já tem ajustes, eles valem (os do aparelho não sobem).
 * Devolve `hadCloudData` para a tela saber se o aparelho recebeu registros de outro lugar.
 */
export async function connectAccount(userId: string, email: string | undefined, transport: SyncTransport): Promise<{ hadCloudData: boolean }> {
  const d = db();
  const remote = await transport.fetchSince();
  const live = remote.filter((r) => !r.deleted);
  const cloudHasSettings = live.some((r) => r.recordType === 'settings');
  const own = (await d.checkIns.count()) + (await d.episodes.count()) + (await d.notes.count()) + (await d.pauses.count());
  // Aparelho novo, conta com dados: a lista de fatores vem da conta (evita duplicar os padrão).
  if (own === 0 && live.some((r) => r.recordType === 'factor')) await d.factors.clear();
  await d.syncMeta.put({ key: 'config', enabled: true, userId, email, cursor: undefined });
  await queueAllLocal(cloudHasSettings ? ['settings'] : []);
  await syncNow(transport);
  return { hadCloudData: live.length > 0 };
}

/** Sai da conta neste aparelho. Os registros continuam aqui e na conta. */
export async function disconnectAccount(): Promise<void> {
  await db().transaction('rw', [db().syncMeta, db().outbox], async () => {
    await db().syncMeta.put({ key: 'config', enabled: false });
    await db().outbox.clear();
  });
}

export async function syncNow(transport: SyncTransport): Promise<SyncReport> {
  const cfg = await db().syncMeta.get('config');
  if (!cfg?.enabled) throw new Error('A conta não está ligada neste aparelho.');
  const rows = await transport.fetchSince(cfg.cursor);
  let cursor = cfg.cursor;
  for (const row of rows) {
    await applyRemote(row);
    if (!cursor || row.updatedAt > cursor) cursor = row.updatedAt;
  }
  const pushed = await pushOutbox(transport);
  await db().syncMeta.update('config', { cursor, lastSyncAt: new Date().toISOString(), lastError: undefined });
  return { pulled: rows.length, pushed };
}

/* ------------------------------ uso automático ----------------------------- */

let running: Promise<SyncReport | undefined> | null = null;
let again = false;

const errorText = (err: unknown): string =>
  err instanceof Error && err.name === 'SyncTransportError'
    ? err.message
    : 'Não foi possível salvar na conta agora. Tento de novo em instantes.';

/**
 * Sincroniza se a conta estiver ligada. Chamadas durante uma rodada não rodam em paralelo:
 * marcam outra ao final (no máximo 3). Erros ficam em `lastError` e não derrubam o app.
 */
export function runSync(getTransport: () => Promise<SyncTransport | null>): Promise<SyncReport | undefined> {
  if (running) { again = true; return running; }
  running = (async () => {
    let report: SyncReport | undefined;
    let rounds = 0;
    try {
      do {
        again = false;
        rounds++;
        if (!(await db().syncMeta.get('config'))?.enabled) return undefined;
        try {
          const transport = await getTransport();
          if (!transport) return undefined;
          report = await syncNow(transport);
        } catch (err) {
          await db().syncMeta.update('config', { lastError: errorText(err) });
          return undefined;
        }
      } while (rounds < 3 && (again || (await db().outbox.count()) > 0));
      return report;
    } finally {
      running = null;
    }
  })();
  return running;
}

/* --------------------------------- envio ---------------------------------- */

async function queueAllLocal(skip: RecordType[] = []): Promise<void> {
  const d = db();
  const now = new Date().toISOString();
  const groups: [{ toCollection: () => { primaryKeys: () => Promise<unknown[]> } }, RecordType][] = [
    [d.checkIns, 'checkIn'], [d.episodes, 'episode'], [d.notes, 'note'],
    [d.factors, 'factor'], [d.pauses, 'pause'], [d.settings, 'settings'],
  ];
  const entries: OutboxEntry[] = [];
  for (const [table, type] of groups) {
    if (skip.includes(type)) continue;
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

async function pushOutbox(transport: SyncTransport): Promise<number> {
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
      rows.push(value === undefined
        ? { recordType: type, recordId: id, deleted: true, data: null }
        : { recordType: type, recordId: id, deleted: false, data: value });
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

async function applyRemote(row: RemoteRow): Promise<void> {
  if (row.deleted) return applyTombstone(row);
  await withRemoteApply(() => mergeIntoLocal(row.recordType, row.recordId, row.data));
}

const PENDING = (type: RecordType, id: string): string => `${type}:${id}`;

async function mergeIntoLocal(type: RecordType, id: string, value: unknown): Promise<void> {
  const d = db();
  switch (type) {
    case 'checkIn': return mergeCheckInRemote(value as CheckIn);
    case 'settings': {
      const local = await d.settings.get('singleton');
      const remote = value as Settings;
      if (!local) return void (await d.settings.put({ ...remote, id: 'singleton' }));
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
  await markOutbox(PENDING('checkIn', drop.id)); // envia a exclusão do id descartado
}

async function applyTombstone(row: RemoteRow): Promise<void> {
  const d = db();
  const key = PENDING(row.recordType, row.recordId);
  if (row.recordType === 'settings') return; // ajustes não são apagados pela conta
  const table = tableFor(row.recordType);
  const local = (await table.get(row.recordId)) as { updatedAt?: string } | undefined;
  if (!local) return;
  if (await d.outbox.get(key)) return; // edição local pendente: envia de volta em vez de apagar
  if (local.updatedAt && local.updatedAt > row.updatedAt) return; // edição local posterior à exclusão
  await withRemoteApply(() => table.delete(row.recordId));
}

function tableFor(type: Exclude<RecordType, 'settings'>): { get: (k: string) => Promise<unknown>; delete: (k: string) => Promise<void> } {
  const d = db();
  switch (type) {
    case 'checkIn': return d.checkIns;
    case 'episode': return d.episodes;
    case 'note': return d.notes;
    case 'factor': return d.factors;
    case 'pause': return d.pauses;
  }
}
