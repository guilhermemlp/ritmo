import { afterEach, describe, expect, it, vi } from 'vitest';

const createClient = vi.fn(() => ({ auth: {} }));
vi.mock('@supabase/supabase-js', () => ({ createClient }));

afterEach(() => vi.unstubAllEnvs());

describe('login da conta', () => {
  it('fica salvo no aparelho e se renova sozinho: só sai quando a pessoa sair', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://exemplo.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_teste');
    const { getClient } = await import('./account');
    await getClient();
    expect(createClient).toHaveBeenCalledWith('https://exemplo.supabase.co', 'sb_publishable_teste', {
      auth: expect.objectContaining({ persistSession: true, autoRefreshToken: true }),
    });
  });
});
