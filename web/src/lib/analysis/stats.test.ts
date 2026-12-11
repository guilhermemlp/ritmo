import { describe, expect, it } from 'vitest';
import {
  blockBootstrap, cliffDelta, cliffStrength, epsilonStrength, kruskalWallis, mannWhitneyU, pairLevel, ranks, rhoStrength, spearman, topShare,
} from '@/lib/analysis/stats';

describe('postos e Spearman', () => {
  it('empates recebem a média dos postos', () => {
    expect(ranks([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
    expect(ranks([3, 1, 2])).toEqual([3, 1, 2]);
  });
  it('positivo, negativo e sem associação monotônica', () => {
    expect(spearman([1, 2, 3, 4, 5], [2, 4, 6, 8, 10])).toBeCloseTo(1, 12);
    expect(spearman([1, 2, 3, 4, 5], [9, 7, 5, 3, 1])).toBeCloseTo(-1, 12);
    // Relação em U: forte, mas não monotônica → rho 0.
    expect(spearman([-2, -1, 0, 1, 2], [4, 1, 0, 1, 4])).toBeCloseTo(0, 12);
  });
  it('empates em escala ordinal (valor conferido à mão)', () => {
    expect(spearman([1, 2, 3, 4, 5], [5, 6, 7, 8, 7])).toBeCloseTo(0.8207826816681233, 10);
  });
  it('valor extremo não muda a ordem: rho continua 1', () => {
    expect(spearman([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [1, 2, 3, 4, 5, 6, 7, 8, 9, 1000])).toBeCloseTo(1, 12);
  });
  it('sem variação não tem coeficiente (não é 0)', () => {
    expect(spearman([3, 3, 3, 3], [1, 2, 3, 4])).toBeUndefined();
    expect(spearman([1, 2], [1, 2, 3])).toBeUndefined();
  });
});

describe('comparação de grupos', () => {
  it('dois grupos: U de Mann-Whitney e delta de Cliff', () => {
    expect(mannWhitneyU([1, 2, 3], [4, 5, 6])).toBe(0);
    expect(cliffDelta([1, 2, 3], [4, 5, 6])).toBe(-1);
    expect(cliffDelta([4, 5, 6], [1, 2, 3])).toBe(1);
    expect(mannWhitneyU([1, 2], [1, 2])).toBe(2);
    expect(cliffDelta([1, 2], [1, 2])).toBe(0);
    expect(cliffDelta([], [1])).toBeUndefined();
  });
  it('três grupos: Kruskal-Wallis com e sem empates (valores conferidos à mão)', () => {
    const r = kruskalWallis([[1, 2, 3], [4, 5, 6], [7, 8, 9]])!;
    expect(r.h).toBeCloseTo(7.2, 10);
    expect(r.epsilon2).toBeCloseTo(0.9, 10);
    expect(kruskalWallis([[1, 1, 2], [2, 3, 3]])!.h).toBeCloseTo(3.3333333333, 8);
    expect(kruskalWallis([[2, 2], [2, 2]])).toBeUndefined();
    expect(kruskalWallis([[1, 2], []])).toBeUndefined();
  });
});

describe('intervalo por bootstrap em blocos', () => {
  const xs = Array.from({ length: 30 }, (_, i) => i);
  const items = xs.map((x) => ({ x, y: 2 * x + 1 }));
  const stat = (s: readonly { x: number; y: number }[]) => spearman(s.map((i) => i.x), s.map((i) => i.y));
  it('é reprodutível (semente fixa)', () => {
    const noisy = xs.map((x) => ({ x, y: (x * 7) % 11 }));
    expect(blockBootstrap(noisy, stat)).toEqual(blockBootstrap(noisy, stat));
  });
  it('relação perfeita dá intervalo [1, 1]', () => {
    const ci = blockBootstrap(items, stat)!;
    expect(ci.lo).toBeCloseTo(1, 10);
    expect(ci.hi).toBeCloseTo(1, 10);
    expect(ci.level).toBe(0.95);
  });
  it('sem intervalo quando muitas reamostras não têm valor', () => {
    const quase = xs.map((x) => ({ x: x === 0 ? 1 : 0, y: x }));
    expect(blockBootstrap(quase, stat)).toBeUndefined();
    expect(blockBootstrap(items.slice(0, 3), stat)).toBeUndefined();
  });
});

describe('quantidade de dados e palavras', () => {
  it('limites: menos de 10 nada; 10–19 só olhar; 20–29 exploratória; 30+ mais dados', () => {
    expect([9, 10, 19, 20, 29, 30].map(pairLevel)).toEqual(['none', 'visual', 'visual', 'exploratory', 'exploratory', 'descriptive']);
  });
  it('concentração e intensidade', () => {
    expect(topShare([3, 3, 3, 3, 2])).toBe(0.8);
    expect(topShare([])).toBe(0);
    expect([0.05, 0.2, 0.4, 0.6].map(rhoStrength)).toEqual(['none', 'weak', 'moderate', 'strong']);
    expect([-0.6, 0.1].map(cliffStrength)).toEqual(['strong', 'none']);
    expect([0.005, 0.05, 0.1, 0.3].map(epsilonStrength)).toEqual(['none', 'weak', 'moderate', 'strong']);
  });
});
