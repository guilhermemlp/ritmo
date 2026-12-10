import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function serve(buildId?: string): Promise<{ res: Response; body: string }> {
  if (buildId) vi.stubEnv('RITMO_BUILD_ID', buildId);
  const { GET } = await import('./route');
  const res = GET();
  return { res, body: await res.text() };
}

describe('/sw.js', () => {
  it('carimba o id do build na versão do cache', async () => {
    const { body } = await serve('abc123');
    expect(body).toContain("const VERSION = 'ritmo-abc123';");
    expect(body).not.toContain('__BUILD_ID__');
  });

  it('builds diferentes geram arquivos diferentes (é isso que faz o navegador atualizar)', async () => {
    const a = (await serve('build-a')).body;
    vi.resetModules();
    const b = (await serve('build-b')).body;
    expect(a).not.toBe(b);
  });

  it('é servido como JavaScript', async () => {
    const { res } = await serve('x');
    expect(res.headers.get('content-type')).toMatch(/^application\/javascript/);
  });

  it('o activate apaga todo cache que não for exatamente o desta versão', async () => {
    const { body } = await serve('x');
    expect(body).toContain('k !== STATIC && k !== PAGES');
  });
});
