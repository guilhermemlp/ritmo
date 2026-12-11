/**
 * Estatística das Relações (Acompanhar). Funções puras e determinísticas, sem dependências.
 *
 * Escolhas (documentadas em docs/features.md, RF-57):
 * - Spearman (Pearson sobre postos médios) para escalas ordinais e horas de sono. Pearson não é
 *   oferecido: as escalas 1–5 são ordinais.
 * - Mann-Whitney (2 grupos) com delta de Cliff; Kruskal-Wallis (3+ grupos) com épsilon² e correção
 *   de empates.
 * - Sem valor-p: dias seguidos não são independentes e o p sairia otimista. A incerteza vem de um
 *   intervalo por bootstrap em blocos móveis, que mantém dias vizinhos juntos.
 * - Sorteio com semente fixa: os mesmos dados dão sempre o mesmo intervalo.
 */

/** Postos com empates recebendo a média dos postos (1 = menor). */
export function ranks(v: readonly number[]): number[] {
  const idx = v.map((_, i) => i).sort((a, b) => v[a]! - v[b]!);
  const r = new Array<number>(v.length);
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && v[idx[j + 1]!] === v[idx[i]!]) j++;
    for (let k = i; k <= j; k++) r[idx[k]!] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}

/** Correlação de Pearson; undefined se alguma das variáveis não varia. */
function pearson(x: readonly number[], y: readonly number[]): number | undefined {
  const n = x.length;
  if (n < 2) return undefined;
  const mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const a = x[i]! - mx, b = y[i]! - my; sxy += a * b; sxx += a * a; syy += b * b; }
  if (sxx === 0 || syy === 0) return undefined;
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
}

/** Rho de Spearman (com empates); undefined se x ou y for constante. */
export const spearman = (x: readonly number[], y: readonly number[]): number | undefined =>
  x.length === y.length ? pearson(ranks(x), ranks(y)) : undefined;

/**
 * Delta de Cliff: P(a > b) − P(a < b), de −1 a 1. Equivale a 2·U/(na·nb) − 1 do Mann-Whitney
 * (U conta empates como ½). Undefined se algum grupo estiver vazio.
 */
export function cliffDelta(a: readonly number[], b: readonly number[]): number | undefined {
  if (!a.length || !b.length) return undefined;
  let gt = 0, lt = 0;
  for (const x of a) for (const y of b) { if (x > y) gt++; else if (x < y) lt++; }
  return (gt - lt) / (a.length * b.length);
}

/** U de Mann-Whitney do grupo `a` (empates contam ½). */
export function mannWhitneyU(a: readonly number[], b: readonly number[]): number {
  const r = ranks([...a, ...b]);
  const ra = r.slice(0, a.length).reduce((s, v) => s + v, 0);
  return ra - (a.length * (a.length + 1)) / 2;
}

/**
 * Kruskal-Wallis: H com correção de empates e épsilon² = H ÷ (n − 1).
 * Undefined com menos de 2 grupos não vazios ou se todos os valores forem iguais.
 */
export function kruskalWallis(groups: readonly (readonly number[])[]): { h: number; epsilon2: number } | undefined {
  const gs = groups.filter((g) => g.length > 0);
  if (gs.length < 2) return undefined;
  const all = gs.flat(), n = all.length, r = ranks(all);
  let s = 0, off = 0;
  for (const g of gs) { const R = r.slice(off, off + g.length).reduce((a, v) => a + v, 0); s += (R * R) / g.length; off += g.length; }
  const counts = new Map<number, number>();
  all.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  const ties = [...counts.values()].reduce((a, t) => a + t ** 3 - t, 0);
  const c = 1 - ties / (n ** 3 - n);
  if (c <= 0) return undefined;
  const h = ((12 / (n * (n + 1))) * s - 3 * (n + 1)) / c;
  return { h, epsilon2: Math.max(0, Math.min(1, h / (n - 1))) };
}

/** Gerador pseudoaleatório com semente (mulberry32): reprodutível. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tamanho do bloco: ⌈n^(1/3)⌉, no mínimo 3 dias. */
export const blockLength = (n: number): number => Math.max(3, Math.ceil(Math.cbrt(n)));

export interface Interval { lo: number; hi: number; level: number }

/**
 * Intervalo percentil por bootstrap em blocos móveis. `items` em ordem de data; a estatística é
 * recalculada em `reps` reamostras feitas de blocos de dias consecutivos (na ordem dos itens).
 * Undefined se mais de 5% das reamostras não tiverem valor (por exemplo, sem variação).
 */
export function blockBootstrap<T>(
  items: readonly T[], stat: (s: readonly T[]) => number | undefined,
  { reps = 1000, level = 0.95, seed = 20261211 }: { reps?: number; level?: number; seed?: number } = {},
): Interval | undefined {
  const n = items.length;
  if (n < 4) return undefined;
  const L = Math.min(blockLength(n), n), rnd = seeded(seed ^ n), vals: number[] = [];
  let failed = 0;
  for (let b = 0; b < reps; b++) {
    const s: T[] = [];
    while (s.length < n) {
      const start = Math.floor(rnd() * (n - L + 1));
      for (let k = 0; k < L && s.length < n; k++) s.push(items[start + k]!);
    }
    const v = stat(s);
    if (v === undefined || Number.isNaN(v)) failed++; else vals.push(v);
  }
  if (failed > reps * 0.05) return undefined;
  vals.sort((a, b) => a - b);
  const q = (p: number): number => { const i = p * (vals.length - 1), lo = Math.floor(i), hi = Math.ceil(i); return vals[lo]! + (vals[hi]! - vals[lo]!) * (i - lo); };
  const a = (1 - level) / 2;
  return { lo: q(a), hi: q(1 - a), level };
}

// ---------- quantidade de dados ----------

/** Nível de leitura pelo número de pares válidos (critérios operacionais, não garantias). */
export type PairLevel = 'none' | 'visual' | 'exploratory' | 'descriptive';
export const MIN_PAIRS_VISUAL = 10;
export const MIN_PAIRS_ESTIMATE = 20;
export const MIN_PAIRS_DESCRIPTIVE = 30;
/** Grupo com menos dias que isto fica fora das comparações entre grupos. */
export const MIN_GROUP_DAYS = 5;
/** Um valor que ocupa mais que isto da variável: distribuição concentrada. */
export const CONCENTRATED = 0.8;

export function pairLevel(n: number): PairLevel {
  return n < MIN_PAIRS_VISUAL ? 'none' : n < MIN_PAIRS_ESTIMATE ? 'visual' : n < MIN_PAIRS_DESCRIPTIVE ? 'exploratory' : 'descriptive';
}

export const PAIR_LEVEL_LABEL: Record<PairLevel, string> = {
  none: 'Dados insuficientes',
  visual: 'Só para olhar',
  exploratory: 'Estimativa exploratória',
  descriptive: 'Mais dados para descrever',
};

/** Fração ocupada pelo valor mais frequente (1 = constante). */
export function topShare(v: readonly number[]): number {
  if (!v.length) return 0;
  const c = new Map<number, number>();
  v.forEach((x) => c.set(x, (c.get(x) ?? 0) + 1));
  return Math.max(...c.values()) / v.length;
}

// ---------- palavras para o tamanho do efeito ----------

export type Strength = 'none' | 'weak' | 'moderate' | 'strong';
/** |rho|: < 0,1 nenhuma; < 0,3 fraca; < 0,5 moderada; senão forte (convenção de Cohen). */
export const rhoStrength = (r: number): Strength => { const a = Math.abs(r); return a < 0.1 ? 'none' : a < 0.3 ? 'weak' : a < 0.5 ? 'moderate' : 'strong'; };
/** |delta de Cliff|: < 0,147; < 0,33; < 0,474 (Romano et al., 2006). */
export const cliffStrength = (d: number): Strength => { const a = Math.abs(d); return a < 0.147 ? 'none' : a < 0.33 ? 'weak' : a < 0.474 ? 'moderate' : 'strong'; };
/** épsilon²: < 0,01; < 0,08; < 0,26 (Tomczak e Tomczak, 2014). */
export const epsilonStrength = (e: number): Strength => (e < 0.01 ? 'none' : e < 0.08 ? 'weak' : e < 0.26 ? 'moderate' : 'strong');
