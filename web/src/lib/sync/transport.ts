/**
 * Transporte do sync. O motor depende só desta interface.
 * - memoryTransport: servidor simulado, para testes.
 * - supabaseTransport: PostgREST do Supabase (tabela em web/supabase/schema.sql).
 * Só carrega texto cifrado e metadados (docs/backend-contracts.md §4).
 */
import type { RecordType } from '@/lib/db';

export interface RemoteRow {
  ownerKey: string;
  recordType: RecordType;
  recordId: string;
  /** Carimbo do servidor. Usado como cursor de pull. */
  updatedAt: string;
  deleted: boolean;
  iv: string;
  ciphertext: string;
}

export type OutgoingRow = Omit<RemoteRow, 'updatedAt'>;

export interface SyncTransport {
  upsert(rows: OutgoingRow[]): Promise<void>;
  /** Linhas do dono com `updatedAt >= cursor` (sem cursor: todas). */
  fetchSince(ownerKey: string, cursor?: string): Promise<RemoteRow[]>;
  deleteAll(ownerKey: string): Promise<void>;
}

export class SyncTransportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncTransportError';
  }
}

/** Servidor em memória com relógio monotônico. Só para testes. */
export function memoryTransport(): SyncTransport {
  const rows = new Map<string, RemoteRow>();
  let tick = 0;
  const stamp = (): string => new Date(Date.UTC(2026, 0, 1) + ++tick).toISOString();
  return {
    async upsert(batch) {
      for (const r of batch) {
        rows.set(`${r.ownerKey}|${r.recordType}|${r.recordId}`, { ...r, updatedAt: stamp() });
      }
    },
    async fetchSince(ownerKey, cursor) {
      return [...rows.values()]
        .filter((r) => r.ownerKey === ownerKey && (!cursor || r.updatedAt >= cursor))
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    },
    async deleteAll(ownerKey) {
      for (const [k, r] of rows) if (r.ownerKey === ownerKey) rows.delete(k);
    },
  };
}

interface DbRow {
  owner_key: string; record_type: RecordType; record_id: string; updated_at: string;
  deleted: boolean; iv: string; ciphertext: string;
}
const fromDb = (r: DbRow): RemoteRow => ({
  ownerKey: r.owner_key, recordType: r.record_type, recordId: r.record_id, updatedAt: r.updated_at,
  deleted: r.deleted, iv: r.iv, ciphertext: r.ciphertext,
});

const PAGE = 500;

/**
 * Transporte configurado no build (variáveis públicas da Vercel), ou nada se faltar alguma.
 * Ler cada variável pelo nome completo: o Next só embute `process.env.NEXT_PUBLIC_…` escrito assim.
 */
export function configuredTransport(): SyncTransport | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && anonKey ? supabaseTransport({ url, anonKey }) : null;
}

/**
 * Cliente PostgREST do Supabase. A chave pública (anon) identifica o projeto;
 * o acesso aos dados é limitado pelo cabeçalho X-Ritmo-Owner (política RLS em schema.sql).
 */
export function supabaseTransport(opts: { url: string; anonKey: string; fetchImpl?: typeof fetch }): SyncTransport {
  const f = opts.fetchImpl ?? fetch;
  const base = `${opts.url.replace(/\/$/, '')}/rest/v1/sync_records`;
  // Chave antiga (anon) é um JWT e vai também no Authorization. A nova (sb_publishable_…) não é JWT: só no apikey.
  const isJwt = opts.anonKey.startsWith('eyJ');
  const headers = (ownerKey: string, extra: Record<string, string> = {}): Record<string, string> => ({
    apikey: opts.anonKey,
    ...(isJwt ? { Authorization: `Bearer ${opts.anonKey}` } : {}),
    'X-Ritmo-Owner': ownerKey,
    ...extra,
  });
  const check = async (res: Response): Promise<void> => {
    if (!res.ok) throw new SyncTransportError('Não foi possível sincronizar agora. Tente mais tarde.');
  };
  return {
    async upsert(batch) {
      for (let i = 0; i < batch.length; i += PAGE) {
        const chunk = batch.slice(i, i + PAGE).map((r) => ({
          owner_key: r.ownerKey, record_type: r.recordType, record_id: r.recordId,
          deleted: r.deleted, iv: r.iv, ciphertext: r.ciphertext,
        }));
        const res = await f(`${base}?on_conflict=owner_key,record_type,record_id`, {
          method: 'POST',
          headers: headers(batch[0]!.ownerKey, {
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal',
          }),
          body: JSON.stringify(chunk),
        });
        await check(res);
      }
    },
    async fetchSince(ownerKey, cursor) {
      const out: RemoteRow[] = [];
      for (let offset = 0; ; offset += PAGE) {
        const q = new URLSearchParams({
          select: '*', owner_key: `eq.${ownerKey}`, order: 'updated_at.asc,record_type.asc,record_id.asc',
          limit: String(PAGE), offset: String(offset),
        });
        if (cursor) q.set('updated_at', `gte.${cursor}`);
        const res = await f(`${base}?${q.toString()}`, { headers: headers(ownerKey) });
        await check(res);
        const page = (await res.json()) as DbRow[];
        out.push(...page.map(fromDb));
        if (page.length < PAGE) return out;
      }
    },
    async deleteAll(ownerKey) {
      const res = await f(`${base}?owner_key=eq.${encodeURIComponent(ownerKey)}`, {
        method: 'DELETE', headers: headers(ownerKey),
      });
      await check(res);
    },
  };
}
