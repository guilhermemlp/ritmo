/**
 * Resumo para consulta: descrição fiel dos registros, sem médias de escalas nem associações.
 *
 * Mesmas regras do Acompanhar (RF-56/57): cada dia vale a mediana dos seus check-ins; dias de
 * folga ficam fora de tudo; ausência nunca vira zero (só entra no denominador quem respondeu).
 * Escalas relativas ao habitual viram contagem de dias abaixo, no habitual e acima, porque a
 * escala não é nota: "3,2 de 5" sugeriria uma medida absoluta que o registro não tem.
 */
import { addDays } from '@/lib/dates';
import type { CheckIn, DateRange, Episode, LocalDate, PauseRange } from '@/types';
import { dailySeries, dimension, median, recordsIn, type DimKey } from './index';
import { VARS, dailyValues, type VarKey } from './relations';
import { isPausedOn } from '@/lib/calculations';

export interface Run { days: number; from: LocalDate; to: LocalDate }

export interface ScaleSummary {
  /** Dias com valor (mediana do dia). */
  days: number;
  below: number; usual: number; above: number;
  /** Dias com algum check-in no extremo da escala (1 ou 5), mesmo que a mediana do dia não seja. */
  extremeLow: number; extremeHigh: number;
  /** Maior sequência de dias seguidos, todos registrados, abaixo / acima do habitual. */
  longestBelow?: Run; longestAbove?: Run;
}

/** Maior sequência de datas consecutivas que passam no teste (um dia sem registro interrompe). */
function longestRun(values: Map<LocalDate, number>, test: (v: number) => boolean): Run | undefined {
  let best: Run | undefined, cur: Run | undefined;
  for (const date of [...values.keys()].sort()) {
    if (!test(values.get(date)!)) { cur = undefined; continue; }
    cur = cur && addDays(cur.to, 1) === date ? { ...cur, to: date, days: cur.days + 1 } : { days: 1, from: date, to: date };
    if (!best || cur.days > best.days) best = cur;
  }
  return best;
}

export function scaleSummary(checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange, k: DimKey): ScaleSummary {
  const dim = dimension(k);
  const vals = new Map<LocalDate, number>();
  for (const pt of dailySeries(checkIns, pauses, p, k)) if (pt.value !== undefined) vals.set(pt.date, pt.value);
  const v = [...vals.values()];
  const recs = recordsIn(checkIns, pauses, p);
  const daysWith = (level: number): number => new Set(recs.filter((c) => dim.get(c.answers) === level).map((c) => c.date)).size;
  return {
    days: v.length,
    below: v.filter((x) => x < 3).length,
    usual: v.filter((x) => x === 3).length,
    above: v.filter((x) => x > 3).length,
    extremeLow: daysWith(1),
    extremeHigh: daysWith(5),
    longestBelow: longestRun(vals, (x) => x < 3),
    longestAbove: longestRun(vals, (x) => x > 3),
  };
}

export interface SleepSummary {
  nights: number;
  medianHours?: number; minHours?: number; maxHours?: number;
  /** Noites com menos de 6 h 30. */
  short: number;
  /** Descanso ao acordar (escala absoluta 1–5), por dia. */
  restDays: number; restLow: number; restMid: number; restHigh: number;
}

export const SHORT_NIGHT_HOURS = 6.5;

/** Uma noite por dia: a do primeiro check-in do dia que a respondeu (como nas Relações). */
export function sleepSummary(checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange): SleepSummary {
  const hours = [...dailyValues(checkIns, pauses, p, 'sleepHours').values()].filter((x): x is number => typeof x === 'number');
  const rest = [...dailyValues(checkIns, pauses, p, 'rest').values()].filter((x): x is number => typeof x === 'number');
  return {
    nights: hours.length,
    medianHours: median(hours),
    minHours: hours.length ? Math.min(...hours) : undefined,
    maxHours: hours.length ? Math.max(...hours) : undefined,
    short: hours.filter((h) => h < SHORT_NIGHT_HOURS).length,
    restDays: rest.length,
    restLow: rest.filter((x) => x <= 2).length,
    restMid: rest.filter((x) => x === 3).length,
    restHigh: rest.filter((x) => x >= 4).length,
  };
}

export interface YesNo { yes: number; answered: number }

/** Dias com "sim" entre os dias que responderam (mesma regra das Relações: algum sim no dia). */
export function yesNoDays(checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange, key: Extract<VarKey, 'exercise' | 'stressor' | 'caffeine'>): YesNo {
  const v = VARS[key];
  const yesLabel = v.kind === 'category' && v.binary ? v.binary.yes : undefined;
  const vals = [...dailyValues(checkIns, pauses, p, key).values()];
  return { yes: vals.filter((x) => x === yesLabel).length, answered: vals.length };
}

export interface Count { label: string; count: number }

export interface EpisodeSummary {
  total: number;
  days: number;
  /** Urgência 1–5: quantos episódios em cada nível. */
  urgency: number[];
  before: Count[]; beforeAnswered: number;
  sought: Count[]; soughtAnswered: number;
  outcome: Count[]; outcomeAnswered: number;
}

const tally = (xs: readonly string[]): Count[] => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
};

/** Episódios do período, fora dos dias de folga. Frequências simples, cada uma com o seu total. */
export function episodeSummary(episodes: readonly Episode[], pauses: readonly PauseRange[], p: DateRange, outcomeLabel: (o: NonNullable<Episode['outcome']>) => string): EpisodeSummary {
  const eps = episodes.filter((e) => e.date >= p.from && e.date <= p.to && !isPausedOn(e.date, pauses));
  const withBefore = eps.filter((e) => e.before.length > 0);
  const withSought = eps.filter((e) => e.sought);
  const withOutcome = eps.filter((e) => e.outcome);
  return {
    total: eps.length,
    days: new Set(eps.map((e) => e.date)).size,
    urgency: [1, 2, 3, 4, 5].map((u) => eps.filter((e) => e.urgency === u).length),
    before: tally(withBefore.flatMap((e) => e.before)), beforeAnswered: withBefore.length,
    sought: tally(withSought.map((e) => e.sought!)), soughtAnswered: withSought.length,
    outcome: tally(withOutcome.map((e) => outcomeLabel(e.outcome!))), outcomeAnswered: withOutcome.length,
  };
}
