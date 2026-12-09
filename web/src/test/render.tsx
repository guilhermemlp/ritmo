import { render } from '@testing-library/react';
import { vi } from 'vitest';
import type { ReactNode } from 'react';
import { RitmoDB, useDb } from '@/lib/db';
import { AppShell } from '@/components/AppShell';

export const nav = { replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() };
export const route = { path: '/hoje', search: '' };

let n = 0;
/** Banco novo e vazio para cada teste. */
export function freshDb(): RitmoDB {
  const d = new RitmoDB(`ritmo-screen-${n++}`);
  useDb(d);
  return d;
}

export function renderInShell(page: ReactNode): ReturnType<typeof render> {
  return render(<AppShell>{page}</AppShell>);
}
