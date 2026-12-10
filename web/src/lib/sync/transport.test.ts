import { describe, expect, it } from 'vitest';
import { SyncTransportError, supabaseTransport, type OutgoingRow } from './transport';

const row = (i: number): OutgoingRow => ({
  ownerKey: 'owner1', recordType: 'note', recordId: `n${i}`, deleted: false, iv: 'aXY=', ciphertext: 'Y3Q=',
});

describe('transporte Supabase (fetch simulado)', () => {
  it('envia o dono no cabeçalho e nunca a frase', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), init });
      return new Response('', { status: 201 });
    }) as typeof fetch;
    const t = supabaseTransport({ url: 'https://x.supabase.co/', anonKey: 'eyJanon', fetchImpl });
    await t.upsert([row(1)]);
    const [c] = calls;
    expect(c?.url).toBe('https://x.supabase.co/rest/v1/sync_records?on_conflict=owner_key,record_type,record_id');
    const headers = c?.init.headers as Record<string, string>;
    expect(headers['X-Ritmo-Owner']).toBe('owner1');
    expect(headers.Authorization).toBe('Bearer eyJanon');
    // Chave nova (não JWT): só no apikey, sem Authorization.
    calls.length = 0;
    await supabaseTransport({ url: 'https://x', anonKey: 'sb_publishable_abc', fetchImpl }).upsert([row(1)]);
    const h2 = calls[0]?.init.headers as Record<string, string>;
    expect(h2.apikey).toBe('sb_publishable_abc');
    expect(h2.Authorization).toBeUndefined();
    const body = JSON.parse(String(c?.init.body)) as Record<string, unknown>[];
    expect(body[0]).toEqual({
      owner_key: 'owner1', record_type: 'note', record_id: 'n1', deleted: false, iv: 'aXY=', ciphertext: 'Y3Q=',
    });
  });

  it('pagina o pull até acabar', async () => {
    const pages = [
      Array.from({ length: 500 }, (_, i) => ({ owner_key: 'o', record_type: 'note', record_id: `a${i}`, updated_at: '2026-01-01T00:00:00.000Z', deleted: false, iv: 'i', ciphertext: 'c' })),
      [{ owner_key: 'o', record_type: 'note', record_id: 'last', updated_at: '2026-01-02T00:00:00.000Z', deleted: true, iv: '', ciphertext: '' }],
    ];
    let n = 0;
    const fetchImpl = (async () => new Response(JSON.stringify(pages[n++] ?? []), { status: 200 })) as typeof fetch;
    const t = supabaseTransport({ url: 'https://x', anonKey: 'k', fetchImpl });
    const out = await t.fetchSince('o');
    expect(out).toHaveLength(501);
    expect(out.at(-1)?.deleted).toBe(true);
    expect(n).toBe(2);
  });

  it('erro do servidor vira mensagem em português, sem detalhes técnicos', async () => {
    const fetchImpl = (async () => new Response('boom', { status: 500 })) as typeof fetch;
    const t = supabaseTransport({ url: 'https://x', anonKey: 'k', fetchImpl });
    await expect(t.deleteAll('o')).rejects.toBeInstanceOf(SyncTransportError);
    await expect(t.deleteAll('o')).rejects.toThrow('Não foi possível sincronizar agora');
  });
});
