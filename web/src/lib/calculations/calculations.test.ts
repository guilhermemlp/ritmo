import { describe as suite, expect, it } from 'vitest';
import {
  active, baselineBand, buildDays, completionRate, dayBucket, describe, deviations, energyBand, episodeInterval,
  episodeStats, explore, isPausedOn, mean, median, medAdherence, rollingBaseline, sd, sleepRegularity, topFindings,
} from './index';
import { addDays, bedtimeAdjusted, datesInRange, minutesToTime, sleepDurationHours } from '@/lib/dates';
import type { CheckIn, DayRecord, Episode, PauseRange, Scale5 } from '@/types';

const D0 = '2026-01-01';
const day = (i: number, p: Partial<DayRecord> = {}): DayRecord => ({ date: addDays(D0, i), paused: false, episodes: [], ...p });
let seq = 0;
const ep = (date: string, p: Partial<Episode> = {}): Episode => ({
  id: `e-${seq++}`, date, occurredAt: `${date}T22:00:00`, urgency: 3 as Scale5, before: [], ...p,
});
const ci = (date: string, answers: CheckIn['answers'], slot: CheckIn['slot'] = 'morning'): CheckIn => ({
  id: `${date}-${slot}`, date, slot, status: 'complete', createdAt: '', updatedAt: '', answers,
});

suite('datas', () => {
  it('soma dias atravessando o mês', () => expect(addDays('2026-01-30', 3)).toBe('2026-02-02'));
  it('lista o intervalo inclusive', () => expect(datesInRange({ from: '2026-01-01', to: '2026-01-03' })).toHaveLength(3));
  it('trata a virada da meia-noite no sono', () => {
    expect(sleepDurationHours('23:30', '07:00')).toBeCloseTo(7.5);
    expect(sleepDurationHours('00:30', '07:00')).toBeCloseTo(6.5);
    expect(bedtimeAdjusted('00:30')).toBe(1470);
    expect(bedtimeAdjusted('23:00')).toBe(1380);
    expect(minutesToTime(1470)).toBe('00:30');
  });
});

suite('estatística', () => {
  it('média, mediana e desvio', () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(sd([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2);
    expect(mean([])).toBeNaN();
    expect(median([])).toBeNaN();
    expect(sd([])).toBeNaN();
  });
});

suite('pausa e visão diária', () => {
  const pauses: PauseRange[] = [{ id: 'p', startDate: '2026-01-05', endDate: '2026-01-07', createdAt: '' }];
  it('detecta pausa fechada e aberta', () => {
    expect(isPausedOn('2026-01-06', pauses)).toBe(true);
    expect(isPausedOn('2026-01-08', pauses)).toBe(false);
    expect(isPausedOn('2030-01-01', [{ id: 'q', startDate: '2026-01-05', createdAt: '' }])).toBe(true);
  });
  it('active remove dias em pausa', () => {
    expect(active([day(0), day(1, { paused: true })])).toHaveLength(1);
  });
  it('monta o dia: médias, pico/vale, sono, cafeína, medicação atrasada', () => {
    const date = '2026-01-10';
    const days = buildDays([
      ci(date, { sleep: { bedtime: '00:30', wakeTime: '07:00' }, energy: { energy: 2, agitation: 4, anxiety: 3 }, mood: { value: 4 } }, 'morning'),
      ci(date, { energy: { energy: 4 } }, 'midday'),
      ci(date, { routine: { medTaken: true, medTime: '11:00', lastCaffeine: '16:00', exercised: true, stressor: false }, behavior: { completion: 'partial' }, cognition: { speed: 4 } }, 'evening'),
    ], [ep(date)], pauses, { from: date, to: date });
    const d = days[0] as DayRecord;
    expect(d.energy).toBe(3);
    expect([d.energyMin, d.energyMax]).toEqual([2, 4]);
    expect(d.sleepHours).toBeCloseTo(6.5);
    expect(d.shortSleep).toBe(false);
    expect(d.lateCaffeine).toBe(true);
    expect(d.lateMedication).toBe(true);
    expect(d.exercised).toBe(true);
    expect(d.completion).toBe('partial');
    expect(d.episodes).toHaveLength(1);
    expect(d.paused).toBe(false);
  });
  it('dia sem dado fica sem campos, sem imputação', () => {
    const d = buildDays([], [], [], { from: D0, to: D0 })[0] as DayRecord;
    expect(d.energy).toBeUndefined();
    expect(d.sleepHours).toBeUndefined();
  });
  it('sono curto abaixo de 6 h 30', () => {
    const d = buildDays([ci(D0, { sleep: { bedtime: '01:00', wakeTime: '06:30' } })], [], [], { from: D0, to: D0 })[0] as DayRecord;
    expect(d.shortSleep).toBe(true);
  });
});

suite('faixa habitual e sequências', () => {
  it('baseline só existe com 5+ valores anteriores', () => {
    const v = [3, 3, 3, 3, 3, 3];
    expect(rollingBaseline(v, 4)).toBeNaN();
    expect(rollingBaseline(v, 5)).toBe(3);
  });
  it('faixa em torno da mediana', () => {
    const band = baselineBand([3, 3, 3, 3, 3, 3]);
    expect(band[5]?.lo).toBeCloseTo(2.2);
    expect(band[5]?.hi).toBeCloseTo(3.8);
  });
  it('abaixo de 14 dias devolve insufficient', () => {
    expect(deviations(Array(10).fill(3))).toEqual({ status: 'insufficient', have: 10, need: 14 });
  });
  it('acha sequência de 5 dias altos e desvios isolados', () => {
    const v = Array(30).fill(3) as number[];
    for (let i = 15; i <= 19; i++) v[i] = 4.5;
    v[25] = 1.5;
    const events = Array(30).fill(false) as boolean[];
    events[25] = true;
    const r = deviations(v, { events });
    expect(r.status).toBe('ok');
    if (r.status === 'ok') {
      expect(r.value.runs).toEqual([{ start: 15, end: 19, direction: 1 }]);
      expect(r.value.singles).toContain(25);
      expect(r.value.withEvent).toBe(1);
    }
  });
  it('sequência curta (3 dias) não conta como sequência', () => {
    const v = Array(30).fill(3) as number[];
    for (let i = 15; i <= 17; i++) v[i] = 4.5;
    const r = deviations(v);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') {
      expect(r.value.runs).toHaveLength(0);
      expect(r.value.singles.length).toBeGreaterThanOrEqual(3);
    }
  });
  it('sequência que muda de sentido fecha a anterior', () => {
    const v = Array(40).fill(3) as number[];
    for (let i = 15; i <= 18; i++) v[i] = 4.6;
    for (let i = 19; i <= 22; i++) v[i] = 1.4;
    const r = deviations(v);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.value.runs.map((x) => x.direction)).toContain(1);
  });
});

suite('sono', () => {
  it('regularidade com virada da meia-noite', () => {
    const days = [0, 1, 2, 3, 4, 5].map((i) => day(i, { bedtime: i % 2 ? '23:30' : '00:30', wakeTime: '07:00' }));
    const r = sleepRegularity(days);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.value.bedtimeSdMin).toBeCloseTo(30);
  });
  it('insufficient e dias em pausa não contam', () => {
    expect(sleepRegularity([day(0, { bedtime: '23:00', wakeTime: '07:00' })]).status).toBe('insufficient');
    const paused = [0, 1, 2, 3, 4, 5].map((i) => day(i, { bedtime: '23:00', wakeTime: '07:00', paused: true }));
    expect(sleepRegularity(paused)).toEqual({ status: 'insufficient', have: 0, need: 5 });
  });
});

suite('Explorar', () => {
  it('bloqueia com menos de 21 dias', () => {
    expect(explore(Array.from({ length: 10 }, (_, i) => day(i)), 'shortSleep', 'energy', 0)).toEqual({ status: 'insufficient', have: 10, need: 21 });
  });
  it('compara com/sem exposição defasada e devolve n por grupo', () => {
    const ds = Array.from({ length: 30 }, (_, i) => day(i, { shortSleep: i % 3 === 0, energy: i > 0 && (i - 1) % 3 === 0 ? 4 : 3 }));
    const r = explore(ds, 'shortSleep', 'energy', 1);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') {
      expect(r.value.withMean).toBe(4);
      expect(r.value.withoutMean).toBe(3);
      expect(r.value.diff).toBe(1);
      expect(r.value.nWith + r.value.nWithout).toBe(29);
    }
  });
  it('grupo pequeno devolve insufficient (n < 5)', () => {
    const ds = Array.from({ length: 30 }, (_, i) => day(i, { shortSleep: i < 3, energy: 3 }));
    expect(explore(ds, 'shortSleep', 'energy', 0).status).toBe('insufficient');
  });
  it('ignora dias em pausa e dias sem dado', () => {
    const ds = Array.from({ length: 30 }, (_, i) => day(i, { shortSleep: i % 2 === 0, energy: i % 2 ? 2 : 4, paused: i < 4 }));
    const r = explore(ds, 'shortSleep', 'energy', 0);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.value.nWith + r.value.nWithout).toBe(26);
    expect(explore(Array.from({ length: 30 }, (_, i) => day(i)), 'shortSleep', 'energy', 0).status).toBe('insufficient');
  });
  it('episódio no dia usa percentual', () => {
    const ds = Array.from({ length: 30 }, (_, i) => day(i, { stressor: i % 2 === 0, episodes: i % 2 === 0 ? [ep(addDays(D0, i))] : [] }));
    const r = explore(ds, 'stressor', 'episodeDay', 0);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') {
      expect(r.value.withMean).toBe(100);
      expect(r.value.withoutMean).toBe(0);
    }
  });
  it('topFindings ordena pelo efeito e descreve sem causalidade', () => {
    const ds = Array.from({ length: 40 }, (_, i) => day(i, {
      shortSleep: i % 4 === 0, lateCaffeine: i % 5 === 0, energy: i > 0 && (i - 1) % 4 === 0 ? 4.5 : 3, anxiety: 2,
    }));
    const f = topFindings(ds);
    expect(f.length).toBeGreaterThan(0);
    const first = f[0];
    expect(first?.exposure).toBe('shortSleep');
    if (first) {
      const text = describe.explore(first.exposure, first.outcome, first.lag, first.result);
      expect(text).toMatch(/Coincidência observada, não causa/);
      expect(text).not.toMatch(/causou|doença|normal/i);
    }
  });
});

suite('episódios', () => {
  const days = Array.from({ length: 30 }, (_, i) => day(i, { energy: i % 2 ? 4 : 2, shortSleep: i % 3 === 0 }));
  it('exige 5 episódios', () => {
    expect(episodeStats([ep(addDays(D0, 5))], days)).toEqual({ status: 'insufficient', have: 1, need: 5 });
  });
  it('resume contagem, horário, antes, buscava × energia e desfecho', () => {
    const eps = [3, 5, 7, 9, 11, 13].map((i) => ep(addDays(D0, i), {
      urgency: 4, before: ['Cansado', i % 2 ? 'Sozinho' : 'Ansioso'],
      sought: i < 9 ? 'Validação' : 'Excitação', outcome: i < 9 ? 'not_completed' : 'completed',
    }));
    const r = episodeStats(eps, days);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') {
      expect(r.value.count).toBe(6);
      expect(r.value.meanUrgency).toBe(4);
      expect(r.value.topBucket).toBe('Noite');
      expect(r.value.beforeFrequency[0]).toEqual({ label: 'Cansado', share: 1 });
      expect(r.value.soughtByEnergy['Validação']?.high).toBe(3);
      expect(r.value.outcomes['not_completed']).toBe(3);
      expect(r.value.shortSleepAllShare).toBeGreaterThan(0);
    }
  });
  it('intervalo entre dias com episódio (mediana)', () => {
    const eps = [0, 2, 4, 6, 8, 10].map((i) => ep(addDays(D0, i)));
    expect(episodeInterval(eps)).toEqual({ status: 'ok', value: { medianDays: 2 }, samples: 6 });
    expect(episodeInterval([ep(D0)]).status).toBe('insufficient');
  });
  it('faixas do dia e de energia', () => {
    expect([dayBucket(2), dayBucket(8), dayBucket(15), dayBucket(21)]).toEqual(['Madrugada', 'Manhã', 'Tarde', 'Noite']);
    expect([energyBand(2), energyBand(3), energyBand(4), energyBand(undefined)]).toEqual(['low', 'mid', 'high', undefined]);
  });
});

suite('métricas simples', () => {
  it('taxa de conclusão (sim + meio parcial)', () => {
    const ds = ['yes', 'yes', 'partial', 'no', 'yes'].map((c, i) => day(i, { completion: c as DayRecord['completion'] }));
    const r = completionRate(ds);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') {
      expect(r.value.rate).toBeCloseTo(0.7);
      expect(r.value.no).toBe(1);
    }
    expect(completionRate([day(0, { completion: 'yes' })]).status).toBe('insufficient');
  });
  it('adesão: sem medicação ou poucos dados = insufficient', () => {
    const ds = [true, true, false, true, true].map((t, i) => day(i, { medTaken: t }));
    expect(medAdherence(ds, false).status).toBe('insufficient');
    const r = medAdherence(ds, true);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.value).toEqual({ taken: 4, of: 5, rate: 0.8 });
    expect(medAdherence([day(0, { medTaken: true })], true).status).toBe('insufficient');
  });
  it('descrição da regularidade é neutra', () => {
    expect(describe.sleepRegularity(38.4)).toBe('Sua hora de dormir variou ±38 min no período.');
    expect(describe.sleepRegularity(0.3)).toBe('Sua hora de dormir foi a mesma em todo o período.');
  });
});
