import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';

const signOut = vi.fn(async () => undefined);
vi.mock('@/lib/sync/account', () => ({ cloudConfigured: () => true, signOut }));

const { RitmoDB, setDb } = await import('@/lib/db');
const { loadSampleData } = await import('./sample');

describe('dados de exemplo', () => {
  it('saem da conta antes de carregar, para os dados fictícios nunca subirem', async () => {
    setDb(new RitmoDB('ritmo-sample-test'));
    await loadSampleData(3);
    expect(signOut).toHaveBeenCalled();
  });
});
