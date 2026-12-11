/**
 * Cálculos do Ritmo (docs/contracts.md §5). Funções PURAS: não acessam banco nem relógio.
 * Regras: dias em pausa saem do cálculo; dia sem dado não entra (sem imputação);
 * cada função tem mínimo de amostras e devolve MetricResult.
 */
import { addDays, bedtimeAdjusted, datesInRange, sleepDurationHours, timeToMinutes } from '@/lib/dates';
import type {
  CheckIn, DateRange, DayRecord, Episode, LocalDate, MetricResult, PauseRange, TimeOfDay,
} from '@/types';

/* ------------------------------ constantes ------------------------------ */
export const MIN_BASELINE = 5;
export const MIN_DEVIATION_DAYS = 14;
export const MIN_EXPLORE_DAYS = 21;
export const MIN_GROUP = 5;
export const MIN_EPISODES = 5;
export const MIN_SAMPLES = 5;
export const SHORT_SLEEP_HOURS = 6.5;
export const LATE_CAFFEINE = '15:00';

/* ----------------------------- estatística ------------------------------ */
export const mean = (a: readonly number[]): number =>
  a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN;

export function median(a: readonly number[]): number {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
}

/** Desvio-padrão populacional. */
export function sd(a: readonly number[]): number {
  if (!a.length) return NaN;
  const m = mean(a);
  return Math.sqrt(mean(a.map((v) => (v - m) ** 2)));
}

const ok = <T>(value: T, samples: number): MetricResult<T> => ({ status: 'ok', value, samples });
const lack = (have: number, need: number): MetricResult<never> => ({ status: 'insufficient', have, need });
const defined = (v: number | undefined): v is number => v !== undefined && !Number.isNaN(v);

/* ----------------------------- visão diária ----------------------------- */
export interface BuildDaysOptions {
  /** Horário combinado da medicação; dose depois de alvo + tolerância conta como atrasada. */
  medTargetTime?: TimeOfDay;
  medToleranceMin?: number;
}

export function isPausedOn(date: LocalDate, pauses: readonly PauseRange[]): boolean {
  return pauses.some((p) => date >= p.startDate && (p.endDate === undefined || date <= p.endDate));
}

/**
 * Valor do dia de uma escala: mediana dos check-ins que responderam (a mesma regra do Acompanhar,
 * RF-56/57), para Hoje, Histórico, Resumo e Acompanhar mostrarem o mesmo dia do mesmo jeito.
 */
const avg = (xs: (number | undefined)[]): number | undefined => {
  const v = xs.filter(defined);
  return v.length ? median(v) : undefined;
};
const SLOT_ORDER = { morning: 0, midday: 1, evening: 2 } as const;
/** Sim/não do dia: sim se algum check-in marcou sim; não só se responderam e ninguém marcou sim. */
const anyYes = (xs: (boolean | undefined)[]): boolean | undefined => (xs.includes(true) ? true : xs.includes(false) ? false : undefined);

/** Monta um DayRecord por dia do intervalo a partir dos registros brutos. */
export function buildDays(
  checkIns: readonly CheckIn[],
  episodes: readonly Episode[],
  pauses: readonly PauseRange[],
  range: DateRange,
  opts: BuildDaysOptions = {},
): DayRecord[] {
  const target = timeToMinutes(opts.medTargetTime ?? '08:00') + (opts.medToleranceMin ?? 60);
  // Agrupa uma vez por data: o Histórico monta meses e anos, e filtrar tudo a cada dia seria lento.
  const ciBy = new Map<LocalDate, CheckIn[]>(), epBy = new Map<LocalDate, Episode[]>();
  for (const c of checkIns) ciBy.set(c.date, [...(ciBy.get(c.date) ?? []), c]);
  for (const e of episodes) epBy.set(e.date, [...(epBy.get(e.date) ?? []), e]);
  return datesInRange(range).map((date): DayRecord => {
    // Ordem do dia (manhã, meio do dia, noite): a noite de sono é a do primeiro check-in que a respondeu.
    const a = [...(ciBy.get(date) ?? [])]
      .sort((x, y) => SLOT_ORDER[x.slot] - SLOT_ORDER[y.slot] || x.createdAt.localeCompare(y.createdAt)).map((c) => c.answers);
    const energies: number[] = a.flatMap((x) => (x.energy?.energy !== undefined ? [x.energy.energy] : []));
    const sleep = a.map((x) => x.sleep).find((s) => s?.bedtime && s.wakeTime);
    const routine = a.flatMap((x) => (x.routine ? [x.routine] : []));
    const med = routine.find((r) => r.medTaken !== undefined);
    const lastCaf = routine.map((r) => r.lastCaffeine).find((t) => t !== undefined);
    const day: DayRecord = {
      date,
      paused: isPausedOn(date, pauses),
      mood: avg(a.map((x) => x.mood?.value)),
      energy: avg(energies),
      agitation: avg(a.map((x) => x.energy?.agitation)),
      anxiety: avg(a.map((x) => x.energy?.anxiety)),
      speed: avg(a.map((x) => x.cognition?.speed)),
      rumination: avg(a.map((x) => x.cognition?.rumination)),
      focus: avg(a.map((x) => x.cognition?.focus)),
      completion: a.map((x) => x.behavior?.completion).find((c) => c !== undefined),
      medTaken: med?.medTaken,
      lateMedication: med?.medTaken && med.medTime ? timeToMinutes(med.medTime) > target : undefined,
      lateCaffeine: lastCaf !== undefined ? lastCaf >= LATE_CAFFEINE : undefined,
      exercised: anyYes(routine.map((r) => r.exercised)),
      stressor: anyYes(routine.map((r) => r.stressor)),
      episodes: epBy.get(date) ?? [],
    };
    if (energies.length) { day.energyMin = Math.min(...energies); day.energyMax = Math.max(...energies); }
    if (sleep?.bedtime && sleep.wakeTime) {
      day.bedtime = sleep.bedtime;
      day.wakeTime = sleep.wakeTime;
      day.sleepHours = sleepDurationHours(sleep.bedtime, sleep.wakeTime);
      day.shortSleep = day.sleepHours < SHORT_SLEEP_HOURS;
    }
    return day;
  });
}

/** Dias que entram nos cálculos: fora de pausa. */
export const active = (days: readonly DayRecord[]): DayRecord[] => days.filter((d) => !d.paused);

/* ----------------------- faixa habitual e sequências -------------------- */
/** Mediana dos `window` valores anteriores a `i` (NaN se houver menos de MIN_BASELINE). */
export function rollingBaseline(values: readonly (number | undefined)[], i: number, window = 14): number {
  const prev = values.slice(Math.max(0, i - window), i).filter(defined);
  return prev.length >= MIN_BASELINE ? median(prev) : NaN;
}

export function baselineBand(
  values: readonly (number | undefined)[], halfWidth = 0.8, window = 14,
): { lo: number; hi: number }[] {
  return values.map((_, i) => {
    const b = rollingBaseline(values, i, window);
    return { lo: b - halfWidth, hi: b + halfWidth };
  });
}

export interface Run { start: number; end: number; direction: 1 | -1 }
export interface Deviations { runs: Run[]; singles: number[]; withEvent: number }

/**
 * Sequências (>= minRun dias seguidos fora da faixa, mesmo sentido) e desvios isolados.
 * `events[i] === true` marca dia com evento estressante.
 */
export function deviations(
  values: readonly (number | undefined)[],
  o: { threshold?: number; minRun?: number; events?: readonly (boolean | undefined)[] } = {},
): MetricResult<Deviations> {
  const threshold = o.threshold ?? 0.8;
  const minRun = o.minRun ?? 4;
  const have = values.filter(defined).length;
  if (have < MIN_DEVIATION_DAYS) return lack(have, MIN_DEVIATION_DAYS);
  const flags = values.map((v, i): 0 | 1 | -1 => {
    const b = rollingBaseline(values, i);
    if (!defined(v) || Number.isNaN(b)) return 0;
    return v > b + threshold ? 1 : v < b - threshold ? -1 : 0;
  });
  const runs: Run[] = [];
  let start = -1;
  const close = (end: number): void => {
    if (start >= 0 && end - start + 1 >= minRun) runs.push({ start, end, direction: flags[start] as 1 | -1 });
    start = -1;
  };
  flags.forEach((f, i) => {
    if (f === 0) { close(i - 1); return; }
    if (start >= 0 && flags[start] !== f) close(i - 1);
    if (start < 0) start = i;
  });
  close(flags.length - 1);
  const inRun = new Set<number>();
  runs.forEach((r) => { for (let k = r.start; k <= r.end; k++) inRun.add(k); });
  const singles = flags.map((f, i) => (f !== 0 && !inRun.has(i) ? i : -1)).filter((i) => i >= 0);
  const withEvent = singles.filter((i) => o.events?.[i] === true).length;
  return ok({ runs, singles, withEvent }, have);
}

/* ------------------------------- sono ----------------------------------- */
export function sleepRegularity(
  days: readonly DayRecord[],
): MetricResult<{ bedtimeSdMin: number; wakeSdMin: number }> {
  const d = active(days).filter((x) => x.bedtime && x.wakeTime);
  if (d.length < MIN_SAMPLES) return lack(d.length, MIN_SAMPLES);
  const bed = d.map((x) => bedtimeAdjusted(x.bedtime as TimeOfDay));
  const wake = d.map((x) => timeToMinutes(x.wakeTime as TimeOfDay));
  return ok({ bedtimeSdMin: sd(bed), wakeSdMin: sd(wake) }, d.length);
}

/* ------------------------------ Explorar -------------------------------- */
export type ExposureKey = 'shortSleep' | 'lateCaffeine' | 'exercise' | 'lateMedication' | 'stressor';
export type OutcomeKey = 'energy' | 'anxiety' | 'agitation' | 'episodeDay';

export const EXPOSURES: Record<ExposureKey, { label: string; test: (d: DayRecord) => boolean | undefined }> = {
  shortSleep: { label: 'Sono curto (menos de 6 h 30)', test: (d) => d.shortSleep },
  lateCaffeine: { label: 'Cafeína depois das 15 h', test: (d) => d.lateCaffeine },
  exercise: { label: 'Exercício', test: (d) => d.exercised },
  lateMedication: { label: 'Medicação atrasada', test: (d) => d.lateMedication },
  stressor: { label: 'Evento estressante', test: (d) => d.stressor },
};

export const OUTCOMES: Record<OutcomeKey, { label: string; get: (d: DayRecord) => number | undefined }> = {
  energy: { label: 'Energia', get: (d) => d.energy },
  anxiety: { label: 'Ansiedade', get: (d) => d.anxiety },
  agitation: { label: 'Agitação', get: (d) => d.agitation },
  episodeDay: { label: 'Episódio no dia', get: (d) => (d.episodes.length ? 100 : 0) },
};

export interface ExploreResult {
  withMean: number; withoutMean: number; nWith: number; nWithout: number; diff: number;
}

/** Compara o desfecho em `d` com/sem a exposição em `d - lag`. Exige 21 dias e n >= 5 por grupo. */
export function explore(
  days: readonly DayRecord[], exposure: ExposureKey, outcome: OutcomeKey, lag: 0 | 1 | 2,
): MetricResult<ExploreResult> {
  if (days.length < MIN_EXPLORE_DAYS) return lack(days.length, MIN_EXPLORE_DAYS);
  const w: number[] = [];
  const wo: number[] = [];
  for (let i = lag; i < days.length; i++) {
    const cur = days[i] as DayRecord;
    const src = days[i - lag] as DayRecord;
    if (cur.paused || src.paused) continue;
    const exp = EXPOSURES[exposure].test(src);
    const out = OUTCOMES[outcome].get(cur);
    if (exp === undefined || !defined(out)) continue;
    (exp ? w : wo).push(out);
  }
  const small = Math.min(w.length, wo.length);
  if (small < MIN_GROUP) return lack(small, MIN_GROUP);
  const withMean = mean(w);
  const withoutMean = mean(wo);
  return ok({ withMean, withoutMean, nWith: w.length, nWithout: wo.length, diff: withMean - withoutMean }, w.length + wo.length);
}

export interface Finding { exposure: ExposureKey; outcome: OutcomeKey; lag: 0 | 1 | 2; effect: number; result: ExploreResult }

/** Combinações ordenadas por |diferença| / desvio-padrão do desfecho. */
export function topFindings(days: readonly DayRecord[]): Finding[] {
  const out: Finding[] = [];
  const act = active(days);
  (Object.keys(EXPOSURES) as ExposureKey[]).forEach((e) =>
    (Object.keys(OUTCOMES) as OutcomeKey[]).forEach((o) =>
      ([0, 1, 2] as const).forEach((lag) => {
        const r = explore(days, e, o, lag);
        if (r.status !== 'ok') return;
        const s = sd(act.map(OUTCOMES[o].get).filter(defined)) || 1;
        out.push({ exposure: e, outcome: o, lag, effect: r.value.diff / s, result: r.value });
      })));
  return out.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
}

/* ------------------------------ episódios -------------------------------- */
export type DayBucket = 'Madrugada' | 'Manhã' | 'Tarde' | 'Noite';
export const dayBucket = (hour: number): DayBucket =>
  hour < 6 ? 'Madrugada' : hour < 12 ? 'Manhã' : hour < 18 ? 'Tarde' : 'Noite';

export type EnergyBand = 'low' | 'mid' | 'high';
export const energyBand = (e: number | undefined): EnergyBand | undefined =>
  !defined(e) ? undefined : e < 2.5 ? 'low' : e > 3.5 ? 'high' : 'mid';

export interface EpisodeStats {
  count: number; meanUrgency: number; topBucket: DayBucket;
  beforeFrequency: { label: string; share: number }[];
  soughtByEnergy: Record<string, Record<EnergyBand, number>>;
  outcomes: Record<string, number>;
  shortSleepPrevShare: number; shortSleepAllShare: number;
}

export function episodeStats(episodes: readonly Episode[], days: readonly DayRecord[]): MetricResult<EpisodeStats> {
  if (episodes.length < MIN_EPISODES) return lack(episodes.length, MIN_EPISODES);
  const n = episodes.length;
  const byDate = new Map(days.map((d, i) => [d.date, i] as const));
  const buckets = new Map<DayBucket, number>();
  const before = new Map<string, number>();
  const sought: Record<string, Record<EnergyBand, number>> = {};
  const outcomes: Record<string, number> = {};
  let shortPrev = 0;
  for (const e of episodes) {
    const b = dayBucket(new Date(e.occurredAt).getHours());
    buckets.set(b, (buckets.get(b) ?? 0) + 1);
    e.before.forEach((x) => before.set(x, (before.get(x) ?? 0) + 1));
    const i = byDate.get(e.date);
    const band = energyBand(i === undefined ? undefined : (days[i] as DayRecord).energy) ?? 'mid';
    const key = e.sought ?? 'Não informado';
    (sought[key] ??= { low: 0, mid: 0, high: 0 })[band]++;
    const oc = e.outcome ?? 'não informado';
    outcomes[oc] = (outcomes[oc] ?? 0) + 1;
    if (i !== undefined && i > 0 && (days[i - 1] as DayRecord).shortSleep) shortPrev++;
  }
  const top = [...buckets.entries()].sort((a, b) => b[1] - a[1])[0] as [DayBucket, number];
  const prevPool = days.slice(0, -1);
  return ok({
    count: n,
    meanUrgency: mean(episodes.map((e) => e.urgency)),
    topBucket: top[0],
    beforeFrequency: [...before.entries()].sort((a, b) => b[1] - a[1]).map(([label, c]) => ({ label, share: c / n })),
    soughtByEnergy: sought,
    outcomes,
    shortSleepPrevShare: shortPrev / n,
    shortSleepAllShare: prevPool.length ? prevPool.filter((d) => d.shortSleep).length / prevPool.length : 0,
  }, n);
}

/** Dias entre dias com episódio (mediana). Só descritivo, nunca meta. */
export function episodeInterval(episodes: readonly Episode[]): MetricResult<{ medianDays: number }> {
  const dates = [...new Set(episodes.map((e) => e.date))].sort();
  if (dates.length < MIN_EPISODES) return lack(dates.length, MIN_EPISODES);
  const gaps = dates.slice(1).map((d, i) => {
    let n = 0;
    let cur = dates[i] as LocalDate;
    while (cur < d) { cur = addDays(cur, 1); n++; }
    return n;
  });
  return ok({ medianDays: median(gaps) }, dates.length);
}

/* ---------------------------- métricas simples --------------------------- */
export function completionRate(days: readonly DayRecord[]): MetricResult<{ rate: number; yes: number; partial: number; no: number }> {
  const d = active(days).filter((x) => x.completion);
  if (d.length < MIN_SAMPLES) return lack(d.length, MIN_SAMPLES);
  const yes = d.filter((x) => x.completion === 'yes').length;
  const partial = d.filter((x) => x.completion === 'partial').length;
  return ok({ rate: (yes + 0.5 * partial) / d.length, yes, partial, no: d.length - yes - partial }, d.length);
}

export function medAdherence(days: readonly DayRecord[], usesMedication: boolean): MetricResult<{ taken: number; of: number; rate: number }> {
  if (!usesMedication) return lack(0, MIN_SAMPLES);
  const d = active(days).filter((x) => x.medTaken !== undefined);
  if (d.length < MIN_SAMPLES) return lack(d.length, MIN_SAMPLES);
  const taken = d.filter((x) => x.medTaken).length;
  return ok({ taken, of: d.length, rate: taken / d.length }, d.length);
}

/* ------------------------------- texto ---------------------------------- */
/** Descrições neutras (NFR-14): sem "normal", sem diagnóstico, sem recomendação. */
export const describe = {
  sleepRegularity: (min: number): string => Math.round(min) === 0
    ? 'Sua hora de dormir foi a mesma em todo o período.'
    : `Sua hora de dormir variou ±${Math.round(min)} min no período.`,
  explore: (e: ExposureKey, o: OutcomeKey, lag: 0 | 1 | 2, r: ExploreResult): string => {
    const when = ['Nos dias com', 'No dia seguinte a', 'Dois dias depois de'][lag] as string;
    const pct = o === 'episodeDay';
    const f = (v: number): string => (pct ? `${Math.round(v)}%` : v.toFixed(1).replace('.', ','));
    return `${when} ${EXPOSURES[e].label.toLowerCase()} (${r.nWith} dias), ${pct ? 'houve episódio em' : `a ${OUTCOMES[o].label.toLowerCase()} média foi`} ${f(r.withMean)}; nos outros ${r.nWithout} dias, ${f(r.withoutMean)}. Coincidência observada, não causa.`;
  },
};
