import { describe, expect, it } from 'vitest';
import {
  compareCoverage, coverage, dailySeries, dimensionsWithData, emotionFrequency, lastDays, levelDistribution,
  median, observations, periodLength, previousPeriod, recordsIn, seriesSufficiency, sufficiency,
} from '@/lib/analysis';
import type { BlockAnswers, CheckIn, PauseRange, Slot } from '@/types';

let seq = 0;
const ci = (date: string, answers: BlockAnswers, slot: Slot = 'evening', status: CheckIn['status'] = 'complete'): CheckIn => ({
  id: `c${++seq}`, date, slot, status, createdAt: `${date}T12:00:00.000Z`, updatedAt: `${date}T12:00:00.000Z`, answers,
});

// Período que atravessa a virada do ano: 29/12/2026 a 04/01/2027 (7 dias).
const P = { from: '2026-12-29', to: '2027-01-04' };
const pausa: PauseRange[] = [{ id: 'p1', startDate: '2027-01-03', endDate: '2027-01-03', createdAt: '2027-01-03T10:00:00.000Z' } as PauseRange];
const dados: CheckIn[] = [
  ci('2026-12-30', { mood: { value: 2, emotions: ['sadness', 'irritability'] } }, 'morning'),
  ci('2026-12-30', { mood: { value: 4, emotions: ['sadness'] } }, 'evening'),
  ci('2027-01-01', { mood: { value: 3 }, sleep: { bedtime: '23:30', wakeTime: '07:15' } }, 'morning', 'draft'),
  ci('2027-01-02', {}, 'morning', 'draft'), // rascunho vazio: não é registro
  ci('2027-01-03', { mood: { value: 5, emotions: ['joy'] } }), // dia em pausa: fica de fora
  ci('2027-01-04', { energy: { energy: 4 } }), // respondeu, mas sem o bloco Humor
  ci('2026-12-28', { mood: { value: 1 } }), // fora do período
];

describe('período', () => {
  it('conta os dias inclusive, atravessando mês, ano e 29 de fevereiro', () => {
    expect(periodLength(P)).toBe(7);
    expect(periodLength({ from: '2028-02-28', to: '2028-03-01' })).toBe(3);
    expect(lastDays(7, '2027-01-04')).toEqual(P);
  });
  it('o período anterior tem o mesmo tamanho e termina na véspera', () => {
    expect(previousPeriod({ from: '2026-03-01', to: '2026-03-07' })).toEqual({ from: '2026-02-22', to: '2026-02-28' });
    expect(previousPeriod(P)).toEqual({ from: '2026-12-22', to: '2026-12-28' });
  });
});

describe('registros e cobertura', () => {
  it('entram só check-ins respondidos, no período e fora de pausa (rascunho com resposta conta)', () => {
    expect(recordsIn(dados, pausa, P).map((c) => c.date)).toEqual(['2026-12-30', '2026-12-30', '2027-01-01', '2027-01-04']);
  });
  it('cobertura = dias com registro ÷ dias fora de pausa', () => {
    expect(coverage(dados, pausa, P)).toEqual({ days: 7, paused: 1, withRecord: 3, without: 3, records: 4, rate: 3 / 6 });
  });
  it('período só de pausa não tem taxa (não é 0%)', () => {
    expect(coverage([], [{ id: 'x', startDate: '2027-01-01', createdAt: '' } as PauseRange], { from: '2027-01-01', to: '2027-01-02' }).rate).toBeUndefined();
  });
});

describe('séries por dia', () => {
  it('mediana dos check-ins do dia (não a média); dia sem resposta é undefined, nunca 0', () => {
    const tres = [ci('2027-03-01', { mood: { value: 1 } }, 'morning'), ci('2027-03-01', { mood: { value: 2 } }, 'midday'), ci('2027-03-01', { mood: { value: 5 } })];
    expect(dailySeries(tres, [], { from: '2027-03-01', to: '2027-03-01' }, 'mood')[0]?.value).toBe(2);
    const s = dailySeries(dados, pausa, P, 'mood');
    expect(s.map((x) => x.value)).toEqual([undefined, 3, undefined, 3, undefined, undefined, undefined]);
    expect(s[1]).toMatchObject({ date: '2026-12-30', n: 2 });
    expect(s.find((x) => x.date === '2027-01-03')?.paused).toBe(true);
  });
  it('duração do sono atravessando a meia-noite', () => {
    expect(dailySeries(dados, pausa, P, 'sleepHours').find((x) => x.date === '2027-01-01')?.value).toBe(7.75);
    const madrugada = [ci('2027-02-10', { sleep: { bedtime: '01:00', wakeTime: '09:00' } })];
    expect(observations(madrugada, [], { from: '2027-02-10', to: '2027-02-10' }, 'sleepHours')).toEqual([8]);
  });
  it('observações são por check-in, não por dia', () => {
    expect(observations(dados, pausa, P, 'mood')).toEqual([2, 4, 3]);
  });
  it('mediana', () => {
    expect(median([2, 4, 3])).toBe(3);
    expect(median([1, 2, 4, 5])).toBe(3);
    expect(median([])).toBeUndefined();
  });
  it('dimensões com dados', () => {
    expect(dimensionsWithData(dados, pausa, P)).toEqual([{ key: 'mood', n: 3 }, { key: 'energy', n: 1 }, { key: 'sleepHours', n: 1 }]);
  });
});

describe('distribuições', () => {
  it('níveis do humor: um por check-in; percentual sobre quem respondeu', () => {
    const d = levelDistribution(dados, pausa, P, 'mood');
    expect(d.total).toBe(3);
    expect(d.levels.map((l) => l.count)).toEqual([0, 1, 1, 1, 0]);
    expect(d.levels[1]).toMatchObject({ label: 'Abaixo', pct: 1 / 3 });
  });
  it('escala absoluta usa os extremos do próprio check-in', () => {
    expect(levelDistribution([], [], P, 'rest').levels.map((l) => l.label)).toEqual(['1 · Exausto', '2', '3 · Razoável', '4', '5 · Muito descansado']);
  });
  it('emoções: base = check-ins com o bloco Humor; percentuais podem somar mais de 100%', () => {
    const e = emotionFrequency(dados, pausa, P);
    expect(e.base).toBe(3);
    expect(e.withAny).toBe(2);
    expect(e.rows).toEqual([
      { id: 'sadness', label: 'Tristeza', count: 2, pct: 2 / 3 },
      { id: 'irritability', label: 'Irritabilidade', count: 1, pct: 1 / 3 },
    ]);
    const juntas = emotionFrequency([ci('2027-01-01', { mood: { emotions: ['sadness', 'irritability'] } })], [], P);
    expect(juntas.rows.reduce((s, r) => s + r.pct, 0)).toBe(2);
  });
  it('nenhuma emoção marcada: lista vazia, base continua', () => {
    expect(emotionFrequency([ci('2027-01-01', { mood: { value: 3 } })], [], P)).toEqual({ base: 1, withAny: 0, rows: [] });
  });
});

describe('suficiência e comparação', () => {
  it('critério fixo e documentado', () => {
    expect(sufficiency(0, 0, 7)).toBe('none');
    expect(sufficiency(6, 6, 7)).toBe('few');
    expect(sufficiency(7, 3, 30)).toBe('partial');
    expect(sufficiency(7, 7, 7)).toBe('ok');
    expect(seriesSufficiency(dailySeries(dados, pausa, P, 'mood'), 3)).toBe('few');
  });
  it('compara só quando os dois períodos têm pelo menos 3 dias com registro', () => {
    const cur = coverage(dados, pausa, P);
    expect(compareCoverage(cur, coverage([], [], previousPeriod(P)))).toBeUndefined();
    const prev = coverage([ci('2026-12-22', { mood: { value: 3 } }), ci('2026-12-23', { mood: { value: 3 } }), ci('2026-12-24', { mood: { value: 3 } })], [], previousPeriod(P));
    expect(compareCoverage(cur, prev)).toEqual({ records: { current: 4, previous: 3, diff: 1 }, withRecord: { current: 3, previous: 3, diff: 0 } });
  });
});
