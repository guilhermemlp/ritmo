import { describe, expect, it } from 'vitest';
import { addDays } from '@/lib/dates';
import { RELATIONS, VARS, analyze, buildPairs, compatible, dailyValues, describeRelation, noComparison, type CorrResult, type GroupResult } from '@/lib/analysis/relations';
import type { BlockAnswers, CheckIn, Episode, PauseRange, Slot } from '@/types';

let seq = 0;
const ci = (date: string, answers: BlockAnswers, slot: Slot = 'evening', createdAt = `${date}T12:00:00.000Z`): CheckIn => ({
  id: `r${++seq}`, date, slot, status: 'complete', createdAt, updatedAt: createdAt, answers,
});
const bed = (h: number): BlockAnswers['sleep'] => ({ bedtime: '23:00', wakeTime: `${String((23 + h) % 24).padStart(2, '0')}:00` });
const one = (d: string) => ({ from: d, to: d });

/** N dias a partir de `from`, com o que `f(i)` devolver em um check-in da manhã. */
const serie = (from: string, n: number, f: (i: number) => BlockAnswers): CheckIn[] =>
  Array.from({ length: n }, (_, i) => ci(addDays(from, i), f(i), 'morning'));

describe('valor por dia', () => {
  it('escalas: mediana dos check-ins do dia', () => {
    const d = [ci('2027-03-01', { mood: { value: 1 } }, 'morning'), ci('2027-03-01', { mood: { value: 2 } }, 'midday'), ci('2027-03-01', { mood: { value: 5 } })];
    expect(dailyValues(d, [], one('2027-03-01'), 'mood').get('2027-03-01')).toBe(2);
  });
  it('sono: a noite do primeiro check-in do dia, não a mediana', () => {
    const d = [ci('2027-03-01', { sleep: bed(5) }, 'evening'), ci('2027-03-01', { sleep: bed(8) }, 'morning')];
    expect(dailyValues(d, [], one('2027-03-01'), 'sleepHours').get('2027-03-01')).toBe(8);
  });
  it('a data é a do registro no aparelho, mesmo perto da meia-noite em UTC', () => {
    const d = [ci('2027-01-01', { mood: { value: 4 } }, 'morning', '2027-01-02T02:30:00.000Z')];
    expect([...dailyValues(d, [], { from: '2026-12-31', to: '2027-01-02' }, 'mood').keys()]).toEqual(['2027-01-01']);
  });
  it('campos antigos ficam de fora; ansiedade ausente no modo essencial não vira valor', () => {
    const d = [ci('2027-03-01', { mood: { value: 3, extra: 'Euforia' }, energy: { energy: 4, combo: 'As duas altas' } })];
    expect(dailyValues(d, [], one('2027-03-01'), 'anxiety').size).toBe(0);
    expect(dailyValues(d, [], one('2027-03-01'), 'mood').get('2027-03-01')).toBe(3);
  });
});

describe('pares e defasagem', () => {
  it('dia seguinte atravessando a virada do ano e o 29 de fevereiro', () => {
    const d = [ci('2026-12-31', { sleep: bed(7) }, 'morning'), ci('2027-01-01', { mood: { value: 4 } })];
    expect(buildPairs(d, [], { from: '2026-12-31', to: '2027-01-01' }, 'sleepHours', 'mood', 1).pairs)
      .toEqual([{ date: '2026-12-31', yDate: '2027-01-01', x: 7, y: 4 }]);
    const b = [ci('2028-02-28', { mood: { value: 2 } }), ci('2028-02-29', { energy: { energy: 5 } })];
    expect(buildPairs(b, [], { from: '2028-02-28', to: '2028-03-01' }, 'mood', 'energy', 1).pairs[0]?.yDate).toBe('2028-02-29');
  });
  it('ausência não vira zero: conta dias sem X e sem Y; folga fica fora', () => {
    const d = [
      ci('2027-03-01', { sleep: bed(7), mood: { value: 3 } }, 'morning'),
      ci('2027-03-02', { sleep: bed(6) }, 'morning'),
      ci('2027-03-03', { mood: { value: 2 } }),
      ci('2027-03-04', { sleep: bed(9), mood: { value: 5 } }, 'morning'),
    ];
    const pausa = [{ id: 'p', startDate: '2027-03-04', endDate: '2027-03-04', createdAt: '' } as PauseRange];
    expect(buildPairs(d, pausa, { from: '2027-03-01', to: '2027-03-05' }, 'sleepHours', 'mood', 0))
      .toEqual({ pairs: [{ date: '2027-03-01', yDate: '2027-03-01', x: 7, y: 3 }], candidates: 4, withoutX: 2, withoutY: 2 });
  });
  it('dia seguinte: o último dia do período não tem par', () => {
    expect(buildPairs([], [], { from: '2027-03-01', to: '2027-03-03' }, 'mood', 'energy', 1).candidates).toBe(2);
  });
});

describe('correlações com dados sintéticos', () => {
  const P = { from: '2027-04-01', to: '2027-05-10' }; // 40 dias
  it('recupera associação positiva e descreve sem causalidade', () => {
    const d = serie(P.from, 30, (i) => ({ sleep: bed(4 + (i % 6)), mood: { value: (1 + Math.min(4, Math.floor((i % 6) * 0.9))) as 1 } }));
    const r = analyze(d, [], P, 'sleepHours', 'mood', 0) as CorrResult;
    expect(r).toMatchObject({ kind: 'corr', n: 30, level: 'descriptive', candidates: 40, withoutX: 10 });
    expect(r.rho).toBeGreaterThan(0.95);
    expect(r.ci!.lo).toBeGreaterThan(0.5);
    const t = describeRelation(r).join(' ');
    expect(t).toMatch(/dias com mais horas de sono apareceram junto com humor mais acima do habitual \(associação forte, positiva\)/);
    expect(t).not.toMatch(/caus|provoc|melhor|pior/i);
  });
  it('recupera associação negativa', () => {
    const d = serie(P.from, 25, (i) => ({ sleep: bed(4 + (i % 5)), energy: { anxiety: (5 - (i % 5)) as 1 } }));
    const r = analyze(d, [], P, 'sleepHours', 'anxiety', 0) as CorrResult;
    expect(r.rho).toBeCloseTo(-1, 10);
    expect(describeRelation(r)[0]).toMatch(/ansiedade menos intensa/);
  });
  it('sem associação monotônica (relação em U)', () => {
    const d = serie(P.from, 30, (i) => ({ sleep: bed(5 + (i % 5)), mood: { value: [5, 3, 1, 3, 5][i % 5] as 1 } }));
    const r = analyze(d, [], P, 'sleepHours', 'mood', 0) as CorrResult;
    expect(r.rho).toBeCloseTo(0, 10);
    expect(describeRelation(r).join(' ')).toMatch(/praticamente não houve associação.*intervalo inclui zero/);
  });
  it('amostra insuficiente: nada abaixo de 10; só o gráfico de 10 a 19', () => {
    const nove = analyze(serie(P.from, 9, (i) => ({ mood: { value: (1 + (i % 5)) as 1, }, energy: { energy: (1 + (i % 5)) as 1 } })), [], P, 'mood', 'energy', 0) as CorrResult;
    expect(nove).toMatchObject({ level: 'none', n: 9 });
    expect(nove.rho).toBeUndefined();
    const quinze = analyze(serie(P.from, 15, (i) => ({ mood: { value: (1 + (i % 5)) as 1 }, energy: { energy: (1 + (i % 5)) as 1 } })), [], P, 'mood', 'energy', 0) as CorrResult;
    expect(quinze).toMatchObject({ level: 'visual', n: 15 });
    expect(quinze.rho).toBeUndefined();
    expect(describeRelation(quinze)[0]).toMatch(/ainda não para estimar/);
  });
  it('variável sem variação não tem coeficiente', () => {
    const r = analyze(serie(P.from, 25, (i) => ({ mood: { value: 3 }, energy: { energy: (1 + (i % 5)) as 1 } })), [], P, 'mood', 'energy', 0) as CorrResult;
    expect(r.constant).toBe(true);
    expect(r.rho).toBeUndefined();
  });
  it('defasagem: X de hoje com Y de amanhã', () => {
    // Humor de amanhã segue a energia de hoje; no mesmo dia, não.
    const e = [1, 3, 5, 2, 4];
    const d = serie(P.from, 31, (i) => ({ energy: { energy: e[i % 5] as 1 }, mood: { value: (i > 0 ? e[(i - 1) % 5] : 3) as 1 } }));
    expect((analyze(d, [], P, 'energy', 'mood', 1) as CorrResult).rho).toBeCloseTo(1, 10);
    expect(Math.abs((analyze(d, [], P, 'energy', 'mood', 0) as CorrResult).rho!)).toBeLessThan(0.5);
  });
});

describe('resultado inconclusivo', () => {
  it('intervalo com zero: não afirma direção, diz que não ficou clara', () => {
    const base: CorrResult = { kind: 'corr', x: 'sleepHours', y: 'mood', lag: 0, n: 60, level: 'descriptive', candidates: 90, withoutX: 30, withoutY: 30, points: [], constant: false, concentrated: false };
    const t = describeRelation({ ...base, rho: -0.12, ci: { lo: -0.42, hi: 0.17, level: 0.95 } });
    expect(t).toEqual(['Nos seus registros, não ficou clara uma associação entre duração do sono e humor: a estimativa foi fraca e negativa, mas o intervalo inclui zero.']);
    expect(t.join(' ')).not.toMatch(/apareceram junto/);
    const clara = describeRelation({ ...base, rho: 0.45, ci: { lo: 0.2, hi: 0.64, level: 0.95 } });
    expect(clara[0]).toMatch(/dias com mais horas de sono apareceram junto com humor mais acima do habitual \(associação moderada, positiva\)/);
  });
});

describe('categorias (qualidade do sono)', () => {
  const P = { from: '2027-06-01', to: '2027-07-15' };
  const cats = ['Dormi bem', 'Tive dificuldade para pegar no sono', 'Acordei várias vezes'];
  it('três grupos: Kruskal-Wallis; categoria com menos de 5 dias fica de fora', () => {
    const d = [
      ...serie(P.from, 24, (i) => ({ sleep: { quality: cats[i % 3] }, mood: { value: (i % 3 === 0 ? 4 : i % 3 === 1 ? 2 : 3) as 1 } })),
      ...serie('2027-07-01', 3, () => ({ sleep: { quality: 'Acordei muito cedo' }, mood: { value: 1 } })),
    ];
    const r = analyze(d, [], P, 'sleepQuality', 'mood', 0) as GroupResult;
    expect(r).toMatchObject({ kind: 'groups', test: 'kruskal-wallis', n: 24, cat: 'sleepQuality', out: 'mood' });
    expect(r.groups.map((g) => [g.label, g.values.length, g.median])).toEqual([['Dormi bem', 8, 4], ['Tive dificuldade para pegar no sono', 8, 2], ['Acordei várias vezes', 8, 3]]);
    expect(r.dropped).toEqual([{ label: 'Acordei muito cedo', n: 3 }]);
    expect(r.effect).toBeCloseTo(1, 10);
    expect(describeRelation(r)[0]).toMatch(/distribuição diferente entre os grupos \(diferença grande\)/);
  });
  it('diferença pequena com intervalo perto de zero: o texto não afirma diferença sem ressalva', () => {
    const g = (label: string) => ({ label, values: [3], dates: ['2027-06-01'], median: 3 });
    const base: GroupResult = { kind: 'groups', x: 'sleepQuality', y: 'mood', lag: 0, n: 36, level: 'descriptive', candidates: 40, withoutX: 4, withoutY: 4,
      cat: 'sleepQuality', out: 'mood', groups: [g('a'), g('b'), g('c')], dropped: [], test: 'kruskal-wallis' };
    const fraca = describeRelation({ ...base, effect: 0.02, ci: { lo: 0.001, hi: 0.17, level: 0.95 } }).join(' ');
    expect(fraca).toMatch(/um pouco diferente entre os grupos \(diferença pequena\)/);
    expect(fraca).toMatch(/começa perto de zero: estes dados também são compatíveis com nenhuma diferença/);
    const clara = describeRelation({ ...base, effect: 0.3, ci: { lo: 0.12, hi: 0.5, level: 0.95 } }).join(' ');
    expect(clara).toMatch(/teve distribuição diferente entre os grupos \(diferença grande\)/);
    expect(clara).not.toMatch(/nenhuma diferença/);
  });
  it('dois grupos: Mann-Whitney com delta de Cliff', () => {
    const d = serie(P.from, 20, (i) => ({ sleep: { quality: cats[i % 2] }, mood: { value: (i % 2 ? 2 : 4) as 1 } }));
    const r = analyze(d, [], P, 'sleepQuality', 'mood', 0) as GroupResult;
    expect(r.test).toBe('mann-whitney');
    expect(r.effect).toBe(1);
  });
  it('categorias nunca viram números nem se cruzam entre si', () => {
    expect(VARS.sleepQuality.kind).toBe('category');
    expect(compatible('sleepQuality', 'sleepQuality')).toBe(false);
    expect(compatible('mood', 'mood')).toBe(false);
    expect(compatible('mood', 'sleepQuality')).toBe(true);
  });
});

describe('fatores do dia (sim/não)', () => {
  const P = { from: '2027-08-01', to: '2027-09-30' };
  it('"com" se algum check-in do dia marcou sim; "sem" só se respondeu não; sem resposta fica de fora', () => {
    const d = [
      ci('2027-08-01', { routine: { exercised: false } }, 'morning'), ci('2027-08-01', { routine: { exercised: true } }),
      ci('2027-08-02', { routine: { exercised: false } }),
      ci('2027-08-03', { mood: { value: 3 } }),
    ];
    const v = dailyValues(d, [], { from: '2027-08-01', to: '2027-08-03' }, 'exercise');
    expect([...v.entries()]).toEqual([['2027-08-01', 'Dias com exercício'], ['2027-08-02', 'Dias sem exercício']]);
  });
  it('cafeína: marcada = com; lista respondida sem ela (inclusive "Nada") = sem; lista vazia ou ausente = sem resposta', () => {
    const d = [
      ci('2027-08-01', { routine: { substances: ['Álcool', 'Cafeína'] } }),
      ci('2027-08-02', { routine: { substances: ['Nada'] } }),
      ci('2027-08-03', { routine: { substances: ['Álcool'] } }),
      ci('2027-08-04', { routine: { substances: [] } }),
      ci('2027-08-05', { routine: { stressor: true } }),
    ];
    const v = dailyValues(d, [], { from: '2027-08-01', to: '2027-08-05' }, 'caffeine');
    expect([...v.entries()]).toEqual([['2027-08-01', 'Dias com cafeína'], ['2027-08-02', 'Dias sem cafeína'], ['2027-08-03', 'Dias sem cafeína']]);
  });
  it('exercício × humor: Mann-Whitney com texto específico e sem causalidade', () => {
    const d = serie(P.from, 30, (i) => ({ routine: { exercised: i % 2 === 0 }, mood: { value: (i % 2 === 0 ? 4 : 3 - (i % 3 === 0 ? 1 : 0)) as 1 } }));
    const r = analyze(d, [], P, 'exercise', 'mood', 0) as GroupResult;
    expect(r).toMatchObject({ kind: 'groups', test: 'mann-whitney', n: 30 });
    expect(r.groups.map((g) => g.label)).toEqual(['Dias com exercício', 'Dias sem exercício']);
    expect(r.effect).toBe(1);
    const t = describeRelation(r).join(' ');
    expect(t).toMatch(/dias com exercício tiveram humor mais acima do habitual que dias sem exercício \(diferença grande\)/);
    expect(t).not.toMatch(/caus|melhor|pior|efeito/i);
  });
  it('cafeína × sono no dia seguinte: a cafeína de D com a noite registrada em D+1', () => {
    const d = [ci('2027-08-31', { routine: { substances: ['Cafeína'] } }), ci('2027-09-01', { sleep: bed(5) }, 'morning')];
    expect(buildPairs(d, [], { from: '2027-08-31', to: '2027-09-01' }, 'caffeine', 'sleepHours', 1).pairs)
      .toEqual([{ date: '2027-08-31', yDate: '2027-09-01', x: 'Dias com cafeína', y: 5 }]);
    expect(RELATIONS.find((r) => r.id === 'cafeina-sono')?.lag).toBe(1);
  });
  it('só um dos grupos com 5 dias ou mais: não há comparação', () => {
    const d = serie(P.from, 25, (i) => ({ routine: { stressor: i < 3 }, mood: { value: 3 } }));
    const r = analyze(d, [], P, 'stressor', 'mood', 0) as GroupResult;
    expect(r.groups.map((g) => g.label)).toEqual(['Dias sem evento estressante']);
    expect(r.dropped).toEqual([{ label: 'Dias com evento estressante', n: 3 }]);
    expect(r.effect).toBeUndefined();
    expect(describeRelation(r)[0]).toMatch(/não há dois grupos para comparar/);
  });
  it('impulso: junta o check-in e os episódios registrados à parte, por presença, sem contar duas vezes', () => {
    const ep = (date: string, hour = '15'): Episode => ({ id: `e${date}${hour}`, date, occurredAt: `${date}T${hour}:00:00.000Z`, urgency: 3, before: [] });
    const d = [
      ci('2027-08-01', { impulsivity: { had: false } }), // respondeu não, mas registrou episódio: com
      ci('2027-08-02', { impulsivity: { had: false } }), // não, sem episódio: sem
      ci('2027-08-03', { impulsivity: { had: true } }), // sim, sem episódio: com
    ];
    const eps = [ep('2027-08-01'), ep('2027-08-01', '18'), ep('2027-08-04'), ep('2027-08-05')];
    const pausa = [{ id: 'p', startDate: '2027-08-05', endDate: '2027-08-05', createdAt: '' } as PauseRange];
    const v = dailyValues(d, pausa, { from: '2027-08-01', to: '2027-08-06' }, 'impulse', eps);
    expect([...v.entries()].sort()).toEqual([
      ['2027-08-01', 'Dias com impulso ou episódio'], ['2027-08-02', 'Dias sem impulso ou episódio'],
      ['2027-08-03', 'Dias com impulso ou episódio'], ['2027-08-04', 'Dias com impulso ou episódio'],
    ]);
    // Sem passar os episódios, o dia 1 contaria como "sem": é o erro que a junção evita.
    expect(dailyValues(d, pausa, { from: '2027-08-01', to: '2027-08-06' }, 'impulse').get('2027-08-01')).toBe('Dias sem impulso ou episódio');
    // Episódios não mudam outras variáveis.
    expect(dailyValues(d, pausa, { from: '2027-08-01', to: '2027-08-06' }, 'stressor', eps).size).toBe(0);
  });
  it('um grupo com 5 a 9 dias e o outro com poucos: "sem comparação", não "dados insuficientes"', () => {
    const d = serie(P.from, 9, (i) => ({ routine: { exercised: i < 7 }, mood: { value: 3 } }));
    const r = analyze(d, [], P, 'exercise', 'mood', 0) as GroupResult;
    expect(r.level).toBe('none');
    expect(noComparison(r)).toBe(true);
    expect(describeRelation(r)).toEqual(['Só "Dias com exercício" tem 5 dias ou mais (7): não há dois grupos para comparar.']);
    // Sem nenhum par, continua sendo falta de dados.
    const vazio = analyze([], [], P, 'exercise', 'mood', 0);
    expect(noComparison(vazio)).toBe(false);
    expect(describeRelation(vazio)[0]).toMatch(/São 0 dias com as duas informações/);
  });
  it('dois fatores sim/não não se cruzam (categoria × categoria)', () => {
    expect(compatible('exercise', 'caffeine')).toBe(false);
    expect(compatible('exercise', 'sleepQuality')).toBe(false);
    expect(compatible('exercise', 'energy')).toBe(true);
  });
});

describe('pensamentos e comportamento', () => {
  it('começar tarefas: mais alto é mais fácil, e o texto diz isso', () => {
    const d = serie('2027-10-01', 25, (i) => ({ sleep: bed(4 + (i % 5)), behavior: { initiation: (1 + (i % 5)) as 1 } }));
    const r = analyze(d, [], { from: '2027-10-01', to: '2027-10-31' }, 'sleepHours', 'initiation', 0) as CorrResult;
    expect(r.rho).toBeCloseTo(1, 10);
    expect(describeRelation(r)[0]).toMatch(/mais horas de sono apareceram junto com mais facilidade para começar as tarefas/);
  });
});

describe('catálogo', () => {
  it('8 relações da primeira etapa + 13 da segunda, todas compatíveis e sem campos inexistentes', () => {
    expect(RELATIONS).toHaveLength(21);
    expect(new Set(RELATIONS.map((r) => r.id)).size).toBe(21);
    RELATIONS.forEach((r) => expect(compatible(r.x, r.y)).toBe(true));
  });
});
