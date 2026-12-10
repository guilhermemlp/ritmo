/** Serve o service worker com o id do build carimbado, para que cada deploy instale uma versão nova. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Gerado uma vez no build (o id vem de next.config.mjs); não depende de nada da requisição.
export const dynamic = 'force-static';

const source = readFileSync(path.join(process.cwd(), 'src/sw/sw.js'), 'utf8');

export function GET(): Response {
  const buildId = process.env.RITMO_BUILD_ID || 'dev';
  return new Response(source.replaceAll('__BUILD_ID__', buildId), {
    headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
  });
}
