/**
 * Transporte entre o aparelho e a conta. O motor depende só desta interface.
 * - memoryTransport: servidor simulado, para testes.
 * - supabaseTransport: tabela `records` do Supabase (web/supabase/schema.sql), com a sessão da conta.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { RecordType } from '@/lib/db';

export interface RemoteRow {
  recordType: RecordType;
  recordId: string;
  /** Carimbo do servidor. Usado como cursor de leitura. */
  updatedAt: string;
  deleted: boolean;
  /** O registro em si; nulo quando apagado. */
  data: unknown;
}

export type OutgoingRow = Omit<RemoteRow, 'updatedAt'>;

export interface SyncTransport {
  upsert(rows: OutgoingRow[]): Promise<void>;
  /** Linhas da conta com `updatedAt >= cursor` (sem cursor: todas). */
  fetchSince(cursor?: string): Promise<RemoteRow[]>;
}

export class SyncTransportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncTransportError';
  }
}

/** Servidor em memória com relógio monotônico, como uma conta. Só para testes. */
export function memoryTransport(): SyncTransport & { rows: Map<string, RemoteRow> } {
  const rows = new Map<string, RemoteRow>();
  let tick = 0;
  const stamp = (): string => new Date(Date.UTC(2026, 0, 1) + ++tick).toISOString();
  return {
    rows,
    async upsert(batch) {
      for (const r of batch) rows.set(`${r.recordType}|${r.recordId}`, { ...structuredClone(r), updatedAt: stamp() });
    },
    async fetchSince(cursor) {
      return [...rows.values()]
        .filter((r) => !cursor || r.updatedAt >= cursor)
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
        .map((r) => structuredClone(r));
    },
  };
}

interface DbRow { record_type: RecordType; record_id: string; updated_at: string; deleted: boolean; data: unknown }

const PAGE = 500;
const FAIL = 'Não foi possível salvar na conta agora. Tento de novo em instantes.';

export function supabaseTransport(client: SupabaseClient, userId: string): SyncTransport {
  return {
    async upsert(batch) {
      for (let i = 0; i < batch.length; i += PAGE) {
        const chunk = batch.slice(i, i + PAGE).map((r) => ({
          user_id: userId, record_type: r.recordType, record_id: r.recordId, deleted: r.deleted, data: r.deleted ? null : r.data,
        }));
        const { error } = await client.from('records').upsert(chunk, { onConflict: 'user_id,record_type,record_id' });
        if (error) throw new SyncTransportError(FAIL);
      }
    },
    async fetchSince(cursor) {
      const out: RemoteRow[] = [];
      for (let offset = 0; ; offset += PAGE) {
        let q = client.from('records').select('record_type,record_id,updated_at,deleted,data')
          .order('updated_at').order('record_type').order('record_id')
          .range(offset, offset + PAGE - 1);
        if (cursor) q = q.gte('updated_at', cursor);
        const { data, error } = await q;
        if (error) throw new SyncTransportError(FAIL);
        const page = (data ?? []) as DbRow[];
        out.push(...page.map((r) => ({
          recordType: r.record_type, recordId: r.record_id, updatedAt: r.updated_at, deleted: r.deleted, data: r.data,
        })));
        if (page.length < PAGE) return out;
      }
    },
  };
}
