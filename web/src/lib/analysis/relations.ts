/**
 * Relações (Acompanhar, RF-57): como duas informações registradas variaram juntas, dia a dia.
 *
 * Camadas, nesta ordem: mapa das variáveis (campo real, tipo, escala, agregação) → valor por dia →
 * pares válidos (com ou sem defasagem) → estatística (`./stats`) → texto descritivo.
 * Associação não é causa: os textos nunca dizem que uma coisa provoca a outra.
 *
 * Correspondência temporal: a data de cada check-in é a data local do aparelho em que foi
 * registrado (não é reconvertida). O sono registrado no dia D é a noite que terminou na manhã de D.
 * Por isso "mesmo dia" já liga a noite ao dia que veio depois dela; "dia seguinte" liga X em D a
 * Y em D+1. Dias de folga ficam fora; dia sem resposta não vira zero, só não forma par.
 */
import { isPausedOn } from '@/lib/calculations';
import { addDays, datesInRange } from '@/lib/dates';
import type { BlockAnswers, CheckIn, DateRange, Episode, LocalDate, PauseRange, Slot } from '@/types';
import { dimension, median, recordsIn, type DimKey } from '.';
import {
  CONCENTRATED, MIN_GROUP_DAYS, blockBootstrap, cliffDelta, cliffStrength, epsilonStrength, kruskalWallis,
  pairLevel, rhoStrength, spearman, topShare, type Interval, type PairLevel, type Strength,
} from './stats';

// ---------- mapa das variáveis ----------

export type VarKey =
  | 'mood' | 'energy' | 'agitation' | 'anxiety' | 'sleepHours' | 'rest' | 'sleepQuality'
  | 'speed' | 'rumination' | 'focus' | 'initiation' | 'sociability'
  | 'exercise' | 'stressor' | 'caffeine' | 'impulse';

interface Base {
  key: VarKey;
  label: string;
  /** Campo real em `CheckIn.answers`. */
  field: string;
  /** Como foi medido e em que modo de registro existe. */
  measure: string;
  /** Regra para vários check-ins no mesmo dia. */
  aggregation: string;
  /** Vem do bloco Sono (a noite que terminou nesse dia)? */
  night: boolean;
}
export interface NumVar extends Base {
  kind: 'ordinal' | 'hours';
  dim: DimKey;
  /** Frases para o texto: valor mais alto e mais baixo. */
  hi: string; lo: string;
}
export interface CatVar extends Base {
  kind: 'category';
  get: (a: BlockAnswers) => string | undefined;
  /** Ordem de exibição (a do check-in); valores fora da lista vêm depois. */
  order: readonly string[];
  /** Sim/não do dia: "com" se algum check-in do dia marcou sim; "sem" só se respondeu não. */
  binary?: { yes: string; no: string };
}
export type Var = NumVar | CatVar;

const MEDIAN = 'Mediana dos check-ins do dia.';
const FIRST = 'Primeiro check-in do dia que respondeu (manhã, depois meio do dia, depois noite).';
const ANY = '"Com" se algum check-in do dia marcou sim; "sem" só se a pergunta foi respondida com não. Sem resposta, o dia fica de fora.';

/** Sim/não vira o rótulo do grupo; sem resposta continua sem resposta. */
const yn = (yes: string, no: string, f: (a: BlockAnswers) => boolean | undefined) => ({
  kind: 'category' as const, night: false, aggregation: ANY, binary: { yes, no }, order: [yes, no] as const,
  get: (a: BlockAnswers): string | undefined => { const v = f(a); return v === undefined ? undefined : v ? yes : no; },
});
/** Cafeína: marcada em "O que você consumiu hoje?"; lista respondida sem ela (inclusive "Nada") = sem cafeína. */
const caffeineOf = (a: BlockAnswers): boolean | undefined => {
  const s = a.routine?.substances;
  return s && s.length ? s.includes('Cafeína') : undefined;
};

export const VARS: Record<VarKey, Var> = {
  mood: { key: 'mood', kind: 'ordinal', dim: 'mood', label: 'Humor', field: 'mood.value', night: false, aggregation: MEDIAN, hi: 'humor mais acima do habitual', lo: 'humor mais abaixo do habitual', measure: 'Escala de 1 (muito abaixo) a 5 (muito acima), relativa ao seu habitual. Todos os modos.' },
  energy: { key: 'energy', kind: 'ordinal', dim: 'energy', label: 'Energia', field: 'energy.energy', night: false, aggregation: MEDIAN, hi: 'energia mais alta', lo: 'energia mais baixa', measure: 'Escala de 1 a 5, relativa ao habitual. Todos os modos.' },
  agitation: { key: 'agitation', kind: 'ordinal', dim: 'agitation', label: 'Agitação interna', field: 'energy.agitation', night: false, aggregation: MEDIAN, hi: 'mais agitação interna', lo: 'menos agitação interna', measure: 'Escala de 1 a 5, relativa ao habitual. Todos os modos.' },
  anxiety: { key: 'anxiety', kind: 'ordinal', dim: 'anxiety', label: 'Ansiedade', field: 'energy.anxiety', night: false, aggregation: MEDIAN, hi: 'ansiedade mais intensa', lo: 'ansiedade menos intensa', measure: 'Escala de 1 a 5, relativa ao habitual. Só no modo completo: dias no modo essencial não têm esse dado.' },
  sleepHours: { key: 'sleepHours', kind: 'hours', dim: 'sleepHours', label: 'Duração do sono', field: 'sleep.bedtime + sleep.wakeTime', night: true, aggregation: FIRST, hi: 'mais horas de sono', lo: 'menos horas de sono', measure: 'Horas entre dormir e acordar, calculadas dos dois horários (atravessando a meia-noite). É a noite que terminou nesse dia.' },
  rest: { key: 'rest', kind: 'ordinal', dim: 'rest', label: 'Descanso ao acordar', field: 'sleep.rest', night: true, aggregation: FIRST, hi: 'mais descanso ao acordar', lo: 'menos descanso ao acordar', measure: 'Escala de 1 (exausto) a 5 (muito descansado). Absoluta, não relativa ao habitual.' },
  sleepQuality: {
    key: 'sleepQuality', kind: 'category', label: 'O que mais marcou a noite', field: 'sleep.quality', night: true, aggregation: FIRST,
    measure: 'Uma opção por registro. Categorias, sem ordem entre si: não viram números. "Acordei várias vezes" só existe no modo essencial.',
    get: (a) => a.sleep?.quality || undefined,
    order: ['Dormi bem', 'Dormi pouco sem sentir necessidade de mais', 'Tive dificuldade para pegar no sono', 'Acordei várias vezes', 'Acordei muito cedo'],
  },
  speed: { key: 'speed', kind: 'ordinal', dim: 'speed', label: 'Velocidade dos pensamentos', field: 'cognition.speed', night: false, aggregation: MEDIAN, hi: 'pensamentos mais rápidos', lo: 'pensamentos mais lentos', measure: 'Escala de 1 (bem mais lentos) a 5 (bem mais rápidos), relativa ao habitual. Todos os modos.' },
  rumination: { key: 'rumination', kind: 'ordinal', dim: 'rumination', label: 'Ruminação', field: 'cognition.rumination', night: false, aggregation: MEDIAN, hi: 'mais ruminação', lo: 'menos ruminação', measure: 'Voltar ao que já aconteceu. Escala de 1 (bem menos) a 5 (bem mais), relativa ao habitual. Todos os modos.' },
  focus: { key: 'focus', kind: 'ordinal', dim: 'focus', label: 'Dificuldade de concentração', field: 'cognition.focus', night: false, aggregation: MEDIAN, hi: 'mais dificuldade de concentração', lo: 'menos dificuldade de concentração', measure: 'Escala de 1 a 5, relativa ao habitual. Mais alto é mais dificuldade. Todos os modos.' },
  initiation: { key: 'initiation', kind: 'ordinal', dim: 'initiation', label: 'Começar as tarefas', field: 'behavior.initiation', night: false, aggregation: MEDIAN, hi: 'mais facilidade para começar as tarefas', lo: 'mais dificuldade para começar as tarefas', measure: 'Escala de 1 (bem mais difícil) a 5 (bem mais fácil), relativa ao habitual. Mais alto é mais fácil. Todos os modos.' },
  sociability: { key: 'sociability', kind: 'ordinal', dim: 'sociability', label: 'Fala e socialização', field: 'behavior.sociability', night: false, aggregation: MEDIAN, hi: 'mais fala e socialização', lo: 'menos fala e socialização', measure: 'Quanto você falou e conviveu. Escala de 1 a 5, relativa ao habitual. Todos os modos. Não é um registro de interações sociais.' },
  exercise: { key: 'exercise', label: 'Exercício', field: 'routine.exercised', measure: '"Fez exercício hoje?" (sim/não). Só no modo completo e no bloco Rotina. Sem tipo, duração nem intensidade.', ...yn('Dias com exercício', 'Dias sem exercício', (a) => a.routine?.exercised) },
  stressor: { key: 'stressor', label: 'Evento estressante', field: 'routine.stressor', measure: '"Houve evento estressante?" (sim/não), no bloco Rotina. Todos os modos. Sem intensidade.', ...yn('Dias com evento estressante', 'Dias sem evento estressante', (a) => a.routine?.stressor) },
  caffeine: { key: 'caffeine', label: 'Cafeína', field: 'routine.substances', measure: 'Cafeína marcada em "O que você consumiu hoje?" (bloco Rotina). Respondida sem cafeína, inclusive "Nada", conta como sem. Quantidade e horário (modo completo) ainda não entram.', ...yn('Dias com cafeína', 'Dias sem cafeína', caffeineOf) },
  impulse: { key: 'impulse', label: 'Impulso ou episódio', field: 'impulsivity.had', measure: 'Duas fontes, por presença no dia (sem contar duas vezes): "Houve algum impulso ou episódio hoje?" no bloco opcional Impulsividade e os episódios registrados à parte (data em que o episódio ocorreu). Com: o check-in marcou sim ou há episódio no dia. Sem: o check-in respondeu não e não há episódio. Não há intensidade nem tipo.', ...yn('Dias com impulso ou episódio', 'Dias sem impulso ou episódio', (a) => a.impulsivity?.had) },
};
export const VAR_KEYS = Object.keys(VARS) as VarKey[];

/** Pares que fazem sentido: variáveis diferentes, e no máximo uma delas categórica. */
export const compatible = (a: VarKey, b: VarKey): boolean => a !== b && !(VARS[a].kind === 'category' && VARS[b].kind === 'category');

// ---------- relações sugeridas ----------

/** `lag`: defasagem própria da relação (escolhida ao tocar nela). */
export interface RelationDef { id: string; x: VarKey; y: VarKey; group: string; lag?: Lag }
export const RELATIONS: readonly RelationDef[] = [
  { id: 'sono-humor', x: 'sleepHours', y: 'mood', group: 'Sono' },
  { id: 'sono-energia', x: 'sleepHours', y: 'energy', group: 'Sono' },
  { id: 'sono-ansiedade', x: 'sleepHours', y: 'anxiety', group: 'Sono' },
  { id: 'descanso-energia', x: 'rest', y: 'energy', group: 'Sono' },
  { id: 'qualidade-humor', x: 'sleepQuality', y: 'mood', group: 'Sono' },
  { id: 'humor-energia', x: 'mood', y: 'energy', group: 'Humor e ativação' },
  { id: 'humor-agitacao', x: 'mood', y: 'agitation', group: 'Humor e ativação' },
  { id: 'ansiedade-agitacao', x: 'anxiety', y: 'agitation', group: 'Humor e ativação' },
  // Etapa 2 (próxima rodada, parte 1): pensamentos e comportamento.
  { id: 'sono-velocidade', x: 'sleepHours', y: 'speed', group: 'Pensamentos e comportamento' },
  { id: 'sono-concentracao', x: 'sleepHours', y: 'focus', group: 'Pensamentos e comportamento' },
  { id: 'sono-tarefas', x: 'sleepHours', y: 'initiation', group: 'Pensamentos e comportamento' },
  { id: 'ruminacao-ansiedade', x: 'rumination', y: 'anxiety', group: 'Pensamentos e comportamento' },
  { id: 'socializacao-humor', x: 'sociability', y: 'mood', group: 'Pensamentos e comportamento' },
  // Fatores do dia: comparação de dias com e sem.
  { id: 'exercicio-humor', x: 'exercise', y: 'mood', group: 'Fatores do dia' },
  { id: 'exercicio-energia', x: 'exercise', y: 'energy', group: 'Fatores do dia' },
  { id: 'estressor-ansiedade', x: 'stressor', y: 'anxiety', group: 'Fatores do dia' },
  { id: 'estressor-humor', x: 'stressor', y: 'mood', group: 'Fatores do dia' },
  // A noite depois da cafeína fica no registro do dia seguinte.
  { id: 'cafeina-sono', x: 'caffeine', y: 'sleepHours', group: 'Fatores do dia', lag: 1 },
  { id: 'cafeina-ansiedade', x: 'caffeine', y: 'anxiety', group: 'Fatores do dia' },
  { id: 'impulso-energia', x: 'impulse', y: 'energy', group: 'Fatores do dia' },
  { id: 'impulso-agitacao', x: 'impulse', y: 'agitation', group: 'Fatores do dia' },
];

// ---------- valor por dia ----------

const SLOT_ORDER: Record<Slot, number> = { morning: 0, midday: 1, evening: 2 };
type DayValue = number | string;

const numOf = (v: Var, a: BlockAnswers): number | undefined => (v.kind === 'category' ? undefined : dimension(v.dim).get(a));
const rawOf = (v: Var, a: BlockAnswers): DayValue | undefined => (v.kind === 'category' ? v.get(a) : numOf(v, a));

/**
 * Um valor por dia para a variável. Escalas do dia: mediana dos check-ins. Campos do bloco Sono
 * (uma noite por dia): o primeiro check-in do dia que respondeu. Sim/não: "com" se algum marcou sim.
 */
export function dailyValues(
  checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange, key: VarKey, episodes: readonly Episode[] = [],
): Map<LocalDate, DayValue> {
  const v = VARS[key], out = new Map<LocalDate, DayValue>(), byDay = new Map<LocalDate, CheckIn[]>();
  recordsIn(checkIns, pauses, p).forEach((c) => byDay.set(c.date, [...(byDay.get(c.date) ?? []), c]));
  byDay.forEach((cs, date) => {
    if (v.kind === 'category' && v.binary) {
      const vals = cs.map((c) => v.get(c.answers)).filter((x) => x !== undefined);
      if (vals.length) out.set(date, vals.includes(v.binary.yes) ? v.binary.yes : v.binary.no);
    } else if (v.night) {
      const first = [...cs].sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot] || a.createdAt.localeCompare(b.createdAt))
        .map((c) => rawOf(v, c.answers)).find((x) => x !== undefined);
      if (first !== undefined) out.set(date, first);
    } else {
      const m = median(cs.map((c) => numOf(v, c.answers)).filter((x): x is number => x !== undefined));
      if (m !== undefined) out.set(date, m);
    }
  });
  // Impulso: um episódio registrado à parte também marca o dia como "com" (presença; não soma).
  if (key === 'impulse' && v.kind === 'category' && v.binary) {
    for (const e of episodes) if (e.date >= p.from && e.date <= p.to && !isPausedOn(e.date, pauses)) out.set(e.date, v.binary.yes);
  }
  return out;
}

// ---------- pares ----------

export type Lag = 0 | 1;
export interface Pair { date: LocalDate; yDate: LocalDate; x: DayValue; y: DayValue }
export interface Pairs {
  pairs: Pair[];
  /** Dias possíveis: X em D e Y em D+lag, os dois dentro do período e fora de folga. */
  candidates: number;
  withoutX: number;
  withoutY: number;
}

export function buildPairs(
  checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange, x: VarKey, y: VarKey, lag: Lag, episodes: readonly Episode[] = [],
): Pairs {
  const xs = dailyValues(checkIns, pauses, p, x, episodes), ys = dailyValues(checkIns, pauses, p, y, episodes);
  const pairs: Pair[] = [];
  let candidates = 0, withoutX = 0, withoutY = 0;
  for (const d of datesInRange(p)) {
    const yd = addDays(d, lag);
    if (yd > p.to || isPausedOn(d, pauses) || isPausedOn(yd, pauses)) continue;
    candidates++;
    const xv = xs.get(d), yv = ys.get(yd);
    if (xv === undefined) withoutX++;
    if (yv === undefined) withoutY++;
    if (xv !== undefined && yv !== undefined) pairs.push({ date: d, yDate: yd, x: xv, y: yv });
  }
  return { pairs, candidates, withoutX, withoutY };
}

// ---------- análise ----------

interface Common extends Omit<Pairs, 'pairs'> { x: VarKey; y: VarKey; lag: Lag; n: number; level: PairLevel }

export interface CorrResult extends Common {
  kind: 'corr';
  points: { date: LocalDate; yDate: LocalDate; x: number; y: number }[];
  /** Só a partir de 20 pares e com variação nas duas variáveis. */
  rho?: number;
  ci?: Interval;
  /** Alguma variável sem variação nenhuma (um valor só). */
  constant: boolean;
  /** Algum valor ocupa mais de 80% de uma das variáveis. */
  concentrated: boolean;
}

export interface Group { label: string; values: number[]; dates: LocalDate[]; median: number }
export interface GroupResult extends Common {
  kind: 'groups';
  /** Qual variável forma os grupos e qual é o resultado. */
  cat: VarKey; out: VarKey;
  /** Grupos com pelo menos 5 dias, na ordem do check-in. */
  groups: Group[];
  /** Categorias deixadas de fora por terem poucos dias. */
  dropped: { label: string; n: number }[];
  test?: 'mann-whitney' | 'kruskal-wallis';
  /** Delta de Cliff (2 grupos: primeiro − segundo) ou épsilon² (3 ou mais). */
  effect?: number;
  ci?: Interval;
}
export type RelationResult = CorrResult | GroupResult;

const estimable = (l: PairLevel): boolean => l === 'exploratory' || l === 'descriptive';

export function analyze(
  checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange, x: VarKey, y: VarKey, lag: Lag, episodes: readonly Episode[] = [],
): RelationResult {
  const { pairs, ...counts } = buildPairs(checkIns, pauses, p, x, y, lag, episodes);
  const catKey = VARS[x].kind === 'category' ? x : VARS[y].kind === 'category' ? y : undefined;

  if (!catKey) {
    const points = pairs.map((q) => ({ date: q.date, yDate: q.yDate, x: q.x as number, y: q.y as number }));
    const n = points.length, level = pairLevel(n);
    const xs = points.map((q) => q.x), ys = points.map((q) => q.y);
    const constant = n > 0 && (new Set(xs).size < 2 || new Set(ys).size < 2);
    const concentrated = topShare(xs) > CONCENTRATED || topShare(ys) > CONCENTRATED;
    const base: CorrResult = { kind: 'corr', x, y, lag, n, level, ...counts, points, constant, concentrated };
    if (!estimable(level) || constant) return base;
    const rho = spearman(xs, ys);
    const ci = blockBootstrap(points, (s) => spearman(s.map((q) => q.x), s.map((q) => q.y)));
    return { ...base, rho, ci };
  }

  const outKey = catKey === x ? y : x;
  const order = (VARS[catKey] as CatVar).order;
  const byCat = new Map<string, { values: number[]; dates: LocalDate[] }>();
  pairs.forEach((q) => {
    const c = String(catKey === x ? q.x : q.y), v = (catKey === x ? q.y : q.x) as number;
    const g = byCat.get(c) ?? { values: [], dates: [] };
    g.values.push(v); g.dates.push(q.yDate);
    byCat.set(c, g);
  });
  const rank = (l: string): number => { const i = order.indexOf(l); return i < 0 ? order.length : i; };
  const all = [...byCat.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
  const groups: Group[] = all.filter(([, g]) => g.values.length >= MIN_GROUP_DAYS).map(([label, g]) => ({ label, ...g, median: median(g.values)! }));
  const dropped = all.filter(([, g]) => g.values.length < MIN_GROUP_DAYS).map(([label, g]) => ({ label, n: g.values.length }));
  const n = groups.reduce((s, g) => s + g.values.length, 0), level = pairLevel(n);
  const base: GroupResult = { kind: 'groups', x, y, lag, n, level, ...counts, cat: catKey, out: outKey, groups, dropped };
  if (!estimable(level) || groups.length < 2) return base;

  const labels = groups.map((g) => g.label);
  // Itens em ordem de data para o bootstrap em blocos.
  const items = groups.flatMap((g) => g.values.map((v, i) => ({ g: g.label, v, d: g.dates[i]! }))).sort((a, b) => a.d.localeCompare(b.d));
  const split = (s: readonly { g: string; v: number }[]): number[][] => labels.map((l) => s.filter((i) => i.g === l).map((i) => i.v));
  if (groups.length === 2) {
    const stat = (s: readonly { g: string; v: number }[]): number | undefined => { const [a, b] = split(s); return cliffDelta(a!, b!); };
    return { ...base, test: 'mann-whitney', effect: stat(items), ci: blockBootstrap(items, stat) };
  }
  const stat = (s: readonly { g: string; v: number }[]): number | undefined => {
    const gs = split(s);
    return gs.some((g) => g.length === 0) ? undefined : kruskalWallis(gs)?.epsilon2;
  };
  return { ...base, test: 'kruskal-wallis', effect: stat(items), ci: blockBootstrap(items, stat) };
}

/** Só o número de pares (barato), para a lista de relações sugeridas. */
export const pairCount = (
  checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange, x: VarKey, y: VarKey, lag: Lag, episodes: readonly Episode[] = [],
): number => buildPairs(checkIns, pauses, p, x, y, lag, episodes).pairs.length;

/** Comparação de grupos sem dois grupos com 5 dias ou mais: existe dado, mas não há o que comparar. */
export const noComparison = (r: RelationResult): boolean => r.kind === 'groups' && r.groups.length < 2 && r.groups.length + r.dropped.length > 0;

// ---------- texto ----------

const STRENGTH_CORR: Record<Strength, string> = { none: 'praticamente nenhuma', weak: 'fraca', moderate: 'moderada', strong: 'forte' };
const STRENGTH_GROUP: Record<Strength, string> = { none: 'praticamente nenhuma', weak: 'pequena', moderate: 'moderada', strong: 'grande' };
const lc = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** Leitura descritiva e cautelosa do resultado (nunca causal). */
export function describeRelation(r: RelationResult): string[] {
  const out: string[] = [];
  const X = VARS[r.x], Y = VARS[r.y];
  if (noComparison(r)) {
    const g = r.kind === 'groups' ? r.groups[0] : undefined;
    out.push(g
      ? `Só "${g.label}" tem 5 dias ou mais (${g.values.length}): não há dois grupos para comparar.`
      : 'Nenhuma categoria tem 5 dias ou mais: não há grupos para comparar.');
    return out;
  }
  if (r.level === 'none') {
    out.push(`São ${r.n} ${r.n === 1 ? 'dia' : 'dias'} com as duas informações. O gráfico aparece a partir de 10, e a estimativa, a partir de 20.`);
    return out;
  }
  if (r.kind === 'corr') {
    if (r.constant) { out.push('Uma das informações teve sempre o mesmo valor no período: não há como estimar associação.'); return out; }
    if (r.rho === undefined) { out.push(`Com ${r.n} dias dá para olhar a nuvem de pontos, mas ainda não para estimar a associação (a partir de 20).`); return out; }
    const s = rhoStrength(r.rho), xh = (X as NumVar).hi, yv = r.rho > 0 ? (Y as NumVar).hi : (Y as NumVar).lo;
    const inconclusive = r.ci !== undefined && r.ci.lo <= 0 && r.ci.hi >= 0;
    const kind = `${STRENGTH_CORR[s]} e ${r.rho > 0 ? 'positiva' : 'negativa'}`;
    if (s === 'none') out.push(`Nos seus registros, praticamente não houve associação entre ${lc(X.label)} e ${lc(Y.label)} no período.`);
    // Intervalo com zero: não afirma direção; primeiro diz que não ficou clara, depois a estimativa.
    else if (inconclusive) {
      out.push(`Nos seus registros, não ficou clara uma associação entre ${lc(X.label)} e ${lc(Y.label)}: a estimativa foi ${kind}, mas o intervalo inclui zero.`);
      if (r.concentrated) out.push('Uma das informações ficou quase sempre no mesmo valor; leia com cautela.');
      return out;
    } else out.push(r.lag === 0
      ? `Nos seus registros, dias com ${xh} apareceram junto com ${yv} (associação ${STRENGTH_CORR[s]}, ${r.rho > 0 ? 'positiva' : 'negativa'}).`
      : `Nos seus registros, dias com ${xh} foram seguidos de dias com ${yv} (associação ${STRENGTH_CORR[s]}, ${r.rho > 0 ? 'positiva' : 'negativa'}).`);
    if (!r.ci) out.push('Não foi possível calcular um intervalo confiável com estes dados.');
    else if (r.ci.lo <= 0 && r.ci.hi >= 0) out.push('O intervalo inclui zero: estes dados também são compatíveis com nenhuma associação.');
    if (r.concentrated) out.push('Uma das informações ficou quase sempre no mesmo valor; leia com cautela.');
    return out;
  }
  const O = VARS[r.out];
  if (r.effect === undefined) { out.push(`Com ${r.n} dias dá para olhar a distribuição de cada grupo, mas ainda não para estimar a diferença (a partir de 20).`); return out; }
  const s = r.test === 'mann-whitney' ? cliffStrength(r.effect) : epsilonStrength(r.effect);
  const C = VARS[r.cat] as CatVar, ON = O as NumVar;
  const nilMw = r.test === 'mann-whitney' && r.ci !== undefined && r.ci.lo <= 0 && r.ci.hi >= 0;
  if (s !== 'none' && nilMw) {
    out.push(`Nos seus registros, não ficou clara uma diferença de ${lc(O.label)} entre os grupos: a estimativa foi uma diferença ${STRENGTH_GROUP[s]}, mas o intervalo inclui zero.`);
    return out;
  }
  if (C.binary && r.test === 'mann-whitney' && s !== 'none') {
    const [g0, g1] = r.groups as [Group, Group];
    out.push(`Nos seus registros, ${lc(g0.label)} tiveram ${r.effect > 0 ? ON.hi : ON.lo} que ${lc(g1.label)} (diferença ${STRENGTH_GROUP[s]}).`);
  } else out.push(s === 'none'
    ? `Nos seus registros, ${lc(O.label)} teve distribuição parecida entre os grupos.`
    : `Nos seus registros, ${lc(O.label)} teve distribuição ${s === 'weak' ? 'um pouco diferente' : 'diferente'} entre os grupos (diferença ${STRENGTH_GROUP[s]}).`);
  // Épsilon² nunca é negativo: o equivalente a "inclui zero" é o intervalo começar abaixo de 0,01 (nenhuma diferença).
  const nil = r.ci && (r.test === 'mann-whitney' ? r.ci.lo <= 0 && r.ci.hi >= 0 : r.ci.lo < 0.01);
  if (!r.ci) out.push('Não foi possível calcular um intervalo confiável com estes dados (grupos pequenos).');
  else if (nil) out.push(r.test === 'mann-whitney'
    ? 'O intervalo inclui zero: estes dados também são compatíveis com nenhuma diferença.'
    : 'O intervalo começa perto de zero: estes dados também são compatíveis com nenhuma diferença.');
  return out;
}

export const DISCLAIMER = 'Estas análises mostram associações observadas nos seus registros. Elas não demonstram causalidade nem substituem avaliação profissional.';
