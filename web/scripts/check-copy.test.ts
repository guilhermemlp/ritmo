import { describe, expect, it } from 'vitest';
import { COPY } from '../src/lib/copy/pt-BR';

/** Lint de linguagem (docs/contracts.md §9): NFR-08 e NFR-14. */
const FORBIDDEN = ['sintoma', 'doença', 'doente', 'transtorno', 'paciente', 'falha', 'streak', 'recaída'];
const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function strings(node: unknown, path: string, out: { path: string; text: string }[]): void {
  if (typeof node === 'string') out.push({ path, text: node });
  else if (typeof node === 'function') out.push({ path, text: String((node as (a: number, b: number) => string)(1, 2)) });
  else if (Array.isArray(node)) node.forEach((v, i) => strings(v, `${path}[${i}]`, out));
  else if (node && typeof node === 'object') Object.entries(node).forEach(([k, v]) => strings(v, path ? `${path}.${k}` : k, out));
}

const all: { path: string; text: string }[] = [];
strings(COPY, '', all);

describe('lint de linguagem', () => {
  it('há textos para verificar', () => expect(all.length).toBeGreaterThan(40));

  it.each(FORBIDDEN)('nenhum texto contém "%s"', (word) => {
    const hits = all.filter((s) => fold(s.text).includes(fold(word)));
    expect(hits.map((h) => h.path)).toEqual([]);
  });

  it('"crise" só aparece na seção help', () => {
    const hits = all.filter((s) => fold(s.text).includes('crise') && !s.path.startsWith('help.'));
    expect(hits.map((h) => h.path)).toEqual([]);
  });

  it('a escala é relativa ao habitual e não valorativa', () => {
    expect(COPY.scale.labels).toEqual(['Muito abaixo', 'Abaixo', 'Habitual', 'Acima', 'Muito acima']);
    const bad = all.filter((s) => /\b(melhor|pior|normal|anormal)\b/i.test(s.text) && !s.path.startsWith('blocks.mood'));
    expect(bad.map((b) => b.path)).toEqual([]);
  });

  it('o aviso de não diagnóstico existe', () => {
    expect(COPY.analysis.notDiagnosis).toMatch(/não faz diagnóstico/i);
  });
});
