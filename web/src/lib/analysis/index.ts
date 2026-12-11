/**
 * Acompanhar (RF-56): agregações para a análise longitudinal.
 *
 * Funções puras, sem React nem banco: recebem os check-ins e as pausas já lidos e devolvem
 * números. As fórmulas estão documentadas em docs/features.md (RF-56) e repetidas aqui.
 *
 * Regras comuns:
 * - Partem dos dados gravados (check-ins com pelo menos um bloco respondido, inclusive rascunhos
 *   salvos automaticamente), como o resto do app (`buildDays`).
 * - Dias em pausa ("dia de folga") ficam fora de tudo: não contam como registro nem como dia
 *   sem registro.
 * - Ausência nunca vira zero: um dia sem resposta é `undefined` e não entra em medianas,
 *   contagens de níveis nem denominadores de percentuais.
 * - Escalas ficam na escala original (1 a 5, relativa ao habitual ou absoluta, conforme o campo).
 */
import { isPausedOn } from '@/lib/calculations';
import { COPY, emotionLabels } from '@/lib/copy/pt-BR';
import { addDays, datesInRange, parseLocal, sleepDurationHours } from '@/lib/dates';
import type { BlockAnswers, CheckIn, DateRange, EmotionId, LocalDate, PauseRange } from '@/types';

// ---------- dimensões ----------

export type DimKey =
  | 'mood' | 'energy' | 'agitation' | 'anxiety' | 'sleepHours' | 'rest'
  | 'speed' | 'rumination' | 'focus' | 'initiation' | 'sociability' | 'initiative';

export interface Dimension {
  key: DimKey;
  label: string;
  /** Bloco do check-in de onde vem. */
  block: string;
  /** O que a escala mede, em uma frase. */
  about: string;
  /** Extremos e meio, como aparecem no check-in. */
  lo: string; mid: string; hi: string;
  /** Faixa do eixo: escalas 1–5; horas de sono 0–14. */
  min: number; max: number;
  /** Escala de 5 níveis (tem distribuição por nível)? */
  levels: boolean;
  /** Valor de um check-in (undefined quando não respondido). */
  get: (a: BlockAnswers) => number | undefined;
}

const rel = { lo: 'Muito abaixo', mid: 'Habitual', hi: 'Muito acima', min: 1, max: 5, levels: true } as const;
const five = (lo: string, mid: string, hi: string) => ({ lo, mid, hi, min: 1, max: 5, levels: true }) as const;

/** Duração do sono de um check-in: só quando os dois horários foram registrados. */
const sleepHoursOf = (a: BlockAnswers): number | undefined =>
  a.sleep?.bedtime && a.sleep.wakeTime ? sleepDurationHours(a.sleep.bedtime, a.sleep.wakeTime) : undefined;

const B = { mood: 'Humor', energy: 'Energia e ativação', sleep: 'Sono', cog: 'Pensamentos e cognição', beh: 'Comportamento e sociabilidade' };

export const DIMENSIONS: readonly Dimension[] = [
  { key: 'mood', label: 'Humor', block: B.mood, about: 'Acima ou abaixo do seu habitual. Não é melhor nem pior.', ...rel, get: (a) => a.mood?.value },
  { key: 'energy', label: 'Energia', block: B.energy, about: 'Disposição, comparada ao seu habitual.', ...rel, get: (a) => a.energy?.energy },
  { key: 'agitation', label: 'Agitação interna', block: B.energy, about: 'Inquietação por dentro. Não é o mesmo que energia.', ...rel, get: (a) => a.energy?.agitation },
  { key: 'anxiety', label: 'Intensidade da ansiedade', block: B.energy, about: 'Quanto a ansiedade pesou, comparado ao habitual (modo completo).', ...rel, get: (a) => a.energy?.anxiety },
  { key: 'sleepHours', label: 'Duração do sono', block: B.sleep, about: 'Horas entre dormir e acordar, inclusive passando da meia-noite. Mais horas não quer dizer sono melhor.', lo: '0 h', mid: '7 h', hi: '14 h', min: 0, max: 14, levels: false, get: sleepHoursOf },
  { key: 'rest', label: 'Descanso ao acordar', block: B.sleep, about: 'Como você se sentiu ao acordar. Escala absoluta, não relativa ao habitual.', ...five('Exausto', 'Razoável', 'Muito descansado'), get: (a) => a.sleep?.rest },
  { key: 'speed', label: 'Velocidade dos pensamentos', block: B.cog, about: 'Pensamentos mais lentos ou mais rápidos que o habitual.', ...five('Bem mais lentos', 'Habitual', 'Bem mais rápidos'), get: (a) => a.cognition?.speed },
  { key: 'rumination', label: 'Ruminação', block: B.cog, about: 'Voltar ao que já aconteceu, comparado ao habitual.', ...five('Bem menos', 'Habitual', 'Bem mais'), get: (a) => a.cognition?.rumination },
  { key: 'focus', label: 'Dificuldade de concentração', block: B.cog, about: 'Mais alto é mais dificuldade, não mais concentração.', ...five('Bem menos', 'Habitual', 'Bem mais'), get: (a) => a.cognition?.focus },
  { key: 'initiation', label: 'Começar as tarefas', block: B.beh, about: 'Mais alto é mais fácil começar.', ...five('Bem mais difícil', 'Habitual', 'Bem mais fácil'), get: (a) => a.behavior?.initiation },
  { key: 'sociability', label: 'Fala e socialização', block: B.beh, about: 'Quanto você falou e conviveu, comparado ao habitual.', ...five('Bem menos', 'Habitual', 'Bem mais'), get: (a) => a.behavior?.sociability },
  { key: 'initiative', label: 'Projetos e iniciativas', block: B.beh, about: 'Vontade de propor e começar coisas novas, comparada ao habitual.', ...five('Bem menos', 'Habitual', 'Bem mais'), get: (a) => a.behavior?.initiative },
];

export const dimension = (k: DimKey): Dimension => DIMENSIONS.find((d) => d.key === k)!;

// ---------- período ----------

/** Quantos dias o período tem (inclusive). Usa datas locais, então o horário de verão não desloca a conta. */
export const periodLength = ({ from, to }: DateRange): number =>
  Math.round((parseLocal(to).getTime() - parseLocal(from).getTime()) / 86_400_000) + 1;

/** Os N dias que terminam em `to` (inclusive). */
export const lastDays = (n: number, to: LocalDate): DateRange => ({ from: addDays(to, -(n - 1)), to });

/** O período imediatamente anterior, com o mesmo número de dias. */
export const previousPeriod = (p: DateRange): DateRange => ({ from: addDays(p.from, -periodLength(p)), to: addDays(p.from, -1) });

// ---------- registros ----------

const answered = (c: CheckIn): boolean => Object.values(c.answers ?? {}).some((b) => b && Object.keys(b).length > 0);

/** Check-ins que entram na análise: dentro do período, com algum bloco respondido, fora de pausa. */
export function recordsIn(checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange): CheckIn[] {
  return checkIns.filter((c) => c.date >= p.from && c.date <= p.to && answered(c) && !isPausedOn(c.date, pauses));
}

// ---------- cobertura ----------

export interface Coverage {
  /** Dias do período. */
  days: number;
  /** Dias em pausa (fora do denominador). */
  paused: number;
  /** Dias com pelo menos um check-in respondido. */
  withRecord: number;
  /** Dias sem registro (fora de pausa). */
  without: number;
  /** Check-ins respondidos. */
  records: number;
  /** withRecord ÷ (days − paused); undefined se o período for todo de pausa. */
  rate?: number;
}

/** Cobertura = dias com registro ÷ dias do período fora de pausa. */
export function coverage(checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange): Coverage {
  const dates = datesInRange(p);
  const paused = dates.filter((d) => isPausedOn(d, pauses)).length;
  const recs = recordsIn(checkIns, pauses, p);
  const withRecord = new Set(recs.map((c) => c.date)).size;
  const eligible = dates.length - paused;
  return { days: dates.length, paused, withRecord, without: eligible - withRecord, records: recs.length, rate: eligible > 0 ? withRecord / eligible : undefined };
}

// ---------- séries ----------

export interface DayPoint {
  date: LocalDate;
  /** Mediana dos check-ins do dia que responderam; undefined = sem registro desse campo. */
  value?: number;
  /** Quantos check-ins do dia responderam. */
  n: number;
  paused: boolean;
}

/**
 * Uma série por dia. Vários check-ins no mesmo dia: mediana (escalas ordinais; um check-in
 * extremo não arrasta o dia). Com dois check-ins, a mediana é o ponto do meio entre eles.
 */
export function dailySeries(checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange, k: DimKey): DayPoint[] {
  const dim = dimension(k);
  const recs = recordsIn(checkIns, pauses, p);
  return datesInRange(p).map((date) => {
    const vals = recs.filter((c) => c.date === date).map((c) => dim.get(c.answers)).filter((v): v is number => v !== undefined);
    return { date, n: vals.length, paused: isPausedOn(date, pauses), value: median(vals) };
  });
}

/** Valores de cada check-in (sem agregar por dia), para distribuições e medianas. */
export function observations(checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange, k: DimKey): number[] {
  const dim = dimension(k);
  return recordsIn(checkIns, pauses, p).map((c) => dim.get(c.answers)).filter((v): v is number => v !== undefined);
}

export function median(v: readonly number[]): number | undefined {
  if (!v.length) return undefined;
  const s = [...v].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

// ---------- distribuições ----------

export interface LevelCount { level: number; label: string; count: number; pct: number }

/** Quantas vezes cada nível 1–5 apareceu (um por check-in). pct = sobre os check-ins que responderam. */
export function levelDistribution(checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange, k: DimKey): { total: number; levels: LevelCount[] } {
  const dim = dimension(k);
  const obs = observations(checkIns, pauses, p, k);
  // Escalas relativas usam os nomes dos níveis; as outras, o número com os extremos e o meio do check-in.
  const names = dim.lo === rel.lo ? COPY.scale.labels : [`1 · ${dim.lo}`, '2', `3 · ${dim.mid}`, '4', `5 · ${dim.hi}`];
  const levels = [1, 2, 3, 4, 5].map((level) => {
    const count = obs.filter((v) => v === level).length;
    return { level, label: names[level - 1]!, count, pct: obs.length ? count / obs.length : 0 };
  });
  return { total: obs.length, levels };
}

export interface EmotionCount { id: EmotionId; label: string; count: number; pct: number }

/**
 * Frequência de cada emoção. Base: check-ins em que o bloco Humor foi respondido (nível, emoções
 * ou outro campo). pct = check-ins com a emoção ÷ base. Como um check-in pode ter várias emoções,
 * os percentuais podem somar mais de 100%. Frequência não é intensidade.
 */
export function emotionFrequency(checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange): { base: number; withAny: number; rows: EmotionCount[] } {
  const recs = recordsIn(checkIns, pauses, p).filter((c) => c.answers.mood && Object.keys(c.answers.mood).length > 0);
  const ids: EmotionId[] = COPY.emotions.list.map(([id]) => id);
  const rows = ids.map((id) => {
    const count = recs.filter((c) => c.answers.mood?.emotions?.includes(id)).length;
    return { id, label: emotionLabels([id])[0]!, count, pct: recs.length ? count / recs.length : 0 };
  }).filter((r) => r.count > 0).sort((a, b) => b.count - a.count || ids.indexOf(a.id) - ids.indexOf(b.id));
  return { base: recs.length, withAny: recs.filter((c) => (c.answers.mood?.emotions?.length ?? 0) > 0).length, rows };
}

/** Dimensões com pelo menos uma observação no período, com a contagem. */
export function dimensionsWithData(checkIns: readonly CheckIn[], pauses: readonly PauseRange[], p: DateRange): { key: DimKey; n: number }[] {
  return DIMENSIONS.map((d) => ({ key: d.key, n: observations(checkIns, pauses, p, d.key).length })).filter((x) => x.n > 0);
}

// ---------- suficiência ----------

export type Sufficiency = 'none' | 'few' | 'partial' | 'ok';

/** Abaixo disso, o gráfico diz "Poucas observações". */
export const MIN_DESCRIPTIVE = 7;
/** Abaixo disso (fração dos dias elegíveis com o campo), "Cobertura parcial". */
export const MIN_COVERAGE = 0.5;

/**
 * Suficiência de um gráfico descritivo (não é porcentagem de confiança, é um critério fixo):
 * - none: nenhuma observação;
 * - few: menos de 7 observações;
 * - partial: 7 ou mais, mas em menos de metade dos dias elegíveis do período;
 * - ok: suficiente para descrever o período (não para tirar conclusões).
 */
export function sufficiency(nObs: number, daysWithValue: number, eligibleDays: number): Sufficiency {
  if (nObs === 0) return 'none';
  if (nObs < MIN_DESCRIPTIVE) return 'few';
  if (eligibleDays > 0 && daysWithValue / eligibleDays < MIN_COVERAGE) return 'partial';
  return 'ok';
}

export const SUFFICIENCY_LABEL: Record<Sufficiency, string> = {
  none: 'Sem dados',
  few: 'Poucas observações',
  partial: 'Cobertura parcial',
  ok: 'Suficiente para descrever',
};

/** Suficiência de uma série diária, com o mesmo critério. */
export const seriesSufficiency = (pts: readonly DayPoint[], nObs: number): Sufficiency =>
  sufficiency(nObs, pts.filter((x) => x.value !== undefined).length, pts.filter((x) => !x.paused).length);

// ---------- comparação com o período anterior ----------

/** Mínimo de dias com registro em cada período para mostrar a comparação. */
export const MIN_COMPARE_DAYS = 3;

export interface Change { current: number; previous: number; diff: number }

/** Diferença simples (atual − anterior), só quando os dois períodos têm o mínimo de dias com registro. */
export function compareCoverage(cur: Coverage, prev: Coverage): { records: Change; withRecord: Change } | undefined {
  if (cur.withRecord < MIN_COMPARE_DAYS || prev.withRecord < MIN_COMPARE_DAYS) return undefined;
  const ch = (a: number, b: number): Change => ({ current: a, previous: b, diff: a - b });
  return { records: ch(cur.records, prev.records), withRecord: ch(cur.withRecord, prev.withRecord) };
}
