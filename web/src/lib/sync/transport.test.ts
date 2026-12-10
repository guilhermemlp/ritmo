import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SyncTransportError, supabaseTransport, type OutgoingRow } from './transport';

const row = (i: number): OutgoingRow => ({ recordType: 'note', recordId: `n${i}`, deleted: false, data: { id: `n${i}`, text: 'oi' } });

/** Cliente falso que registra as chamadas ao PostgREST e devolve respostas prontas. */
function fakeClient(pages: unknown[][] = [], error: unknown = null) {
  const calls: { op: string; args: unknown[] }[] = [];
  let page = 0;
  const query = {
    order(...args: unknown[]) { calls.push({ op: 'order', args }); return query; },
    range(...args: unknown[]) { calls.push({ op: 'range', args }); return query; },
    gte(...args: unknown[]) { calls.push({ op: 'gte', args }); return query; },
    then(res: (v: unknown) => void) { res({ data: pages[page++] ?? [], error }); },
  };
  const client = {
    from: (t: string) => ({
      upsert: async (rows: unknown, opts: unknown) => { calls.push({ op: `upsert:${t}`, args: [rows, opts] }); return { error }; },
      select: (cols: string) => { calls.push({ op: `select:${t}`, args: [cols] }); return query; },
    }),
  } as unknown as SupabaseClient;
  return { client, calls };
}

describe('transporte da conta (Supabase)', () => {
  it('grava na tabela records com o id da conta e sem dados quando apagado', async () => {
    const { client, calls } = fakeClient();
    await supabaseTransport(client, 'u1').upsert([row(1), { recordType: 'episode', recordId: 'e1', deleted: true, data: { x: 1 } }]);
    const [rows, opts] = calls[0]!.args as [Record<string, unknown>[], unknown];
    expect(calls[0]!.op).toBe('upsert:records');
    expect(opts).toEqual({ onConflict: 'user_id,record_type,record_id' });
    expect(rows[0]).toEqual({ user_id: 'u1', record_type: 'note', record_id: 'n1', deleted: false, data: { id: 'n1', text: 'oi' } });
    expect(rows[1]).toMatchObject({ deleted: true, data: null });
  });

  it('lê em páginas a partir do cursor', async () => {
    const full = Array.from({ length: 500 }, (_, i) => ({ record_type: 'note', record_id: `n${i}`, updated_at: '2026-01-01T00:00:00Z', deleted: false, data: {} }));
    const { client, calls } = fakeClient([full, full.slice(0, 3)]);
    const out = await supabaseTransport(client, 'u1').fetchSince('2026-01-01T00:00:00Z');
    expect(out).toHaveLength(503);
    expect(out[0]).toMatchObject({ recordType: 'note', recordId: 'n0', deleted: false });
    expect(calls.filter((c) => c.op === 'gte')).toHaveLength(2);
    expect(calls.filter((c) => c.op === 'range').map((c) => c.args)).toEqual([[0, 499], [500, 999]]);
  });

  it('erro do servidor vira mensagem sem detalhe técnico', async () => {
    const { client } = fakeClient([], { message: 'permission denied for table records' });
    const t = supabaseTransport(client, 'u1');
    await expect(t.upsert([row(1)])).rejects.toBeInstanceOf(SyncTransportError);
    await expect(t.fetchSince()).rejects.toThrow(/Não foi possível salvar/);
  });
});
