'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { baselineBand, completionRate, deviations, mean, medAdherence, sleepRegularity } from '@/lib/calculations';
import { COPY } from '@/lib/copy/pt-BR';
import { parseLocal } from '@/lib/dates';
import { addDays } from '@/lib/dates';
import { useDaysRange, useSettings } from '@/lib/hooks';
import { Icon, SleepChart, TrendChart, nf, toHours } from '@/components/ui';
import type { DateRange, DayRecord } from '@/types';

type Metric = 'energy' | 'mood' | 'agitation' | 'anxiety' | 'all';
const META: Record<Exclude<Metric, 'all'>, { name: string; color: string }> = {
  energy: { name: 'Energia', color: 'var(--sun)' }, mood: { name: 'Humor', color: 'var(--accent)' },
  agitation: { name: 'Agitação', color: 'var(--night)' }, anxiety: { name: 'Ansiedade', color: 'var(--sand)' },
};
const dm = (d: DayRecord): string => { const x = parseLocal(d.date); return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`; };
const corr = (a: number[], b: number[]): number => {
  const ma = mean(a), mb = mean(b); let n = 0, da = 0, db = 0;
  a.forEach((v, i) => { n += (v - ma) * (b[i]! - mb); da += (v - ma) ** 2; db += (b[i]! - mb) ** 2; });
  return n / Math.sqrt(da * db || 1);
};
const defs = (a: (number | undefined)[]): number[] => a.filter((v): v is number => v !== undefined);
const useWide = (): boolean => {
  const [w, setW] = useState(false);
  useEffect(() => { const m = matchMedia('(min-width:960px)'); const f = (): void => setW(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return w;
};

/**
 * Faixa habitual, sustentado × pontual, sono e pensamentos (antiga tela Tendências), dentro do
 * Acompanhar → Dimensões. Lê até 60 dias antes do fim do período para a faixa habitual.
 */
export function TendenciasPanel({ period }: { period: DateRange }): ReactNode {
  const [metric, setMetric] = useState<Metric>('energy');
  const ctxFrom = addDays(period.to, -59) < period.from ? addDays(period.to, -59) : period.from;
  const all = useDaysRange({ from: ctxFrom, to: period.to });
  const { settings } = useSettings();
  const wide = useWide();
  if (!all) return <div aria-busy="true" />;

  const list = all.filter((d) => d.date >= period.from), off = all.length - list.length, n = list.length;
  const filled = all.filter((d) => d.energy !== undefined || d.mood !== undefined).length;
  if (filled < 5) {
    return (
      <>
        <div className="card tint" style={{ marginTop: 8 }}><div className="eyebrow">{COPY.analysis.gathering}</div><h2 className="title" style={{ margin: '8px 0' }}>{filled} de 5 dias</h2>
          <div className="bar" style={{ margin: '10px 0' }}><i style={{ width: `${(filled / 5) * 100}%` }} /></div><p className="sub">Com mais alguns registros, as tendências aparecem aqui. Em Ajustes → Dados, dá para carregar dados de exemplo.</p></div>
      </>
    );
  }

  const W = wide ? 720 : 346, H = wide ? 250 : 176;
  const xl = (i: number): string => dm(list[i]!);
  const valsOf = (k: 'energy' | 'mood' | 'agitation' | 'anxiety', src: DayRecord[]): (number | undefined)[] => src.map((d) => d[k]);
  let chart: ReactNode, legend: ReactNode;
  if (metric === 'all') {
    const s = valsOf('mood', list);
    chart = <TrendChart idle={<><span className="muted">Média do humor no período</span><b>{nf(mean(defs(s)))}</b></>} readout={(i) => <><span className="muted">{xl(i)}</span><b>{s[i] === undefined ? '—' : nf(s[i]!)}</b></>}
      props={{ n, w: W, h: H, label: 'Humor, energia e agitação no período', xl, series: [{ vals: s, color: 'var(--accent)' }, { vals: valsOf('energy', list), color: 'var(--sun)', dash: '7 6' }, { vals: valsOf('agitation', list), color: 'var(--night)', dash: '2 6' }] }} />;
    legend = <><span><i style={{ borderColor: 'var(--accent)' }} />Humor</span><span><i style={{ borderColor: 'var(--sun)', borderTopStyle: 'dashed' }} />Energia</span><span><i style={{ borderColor: 'var(--night)', borderTopStyle: 'dotted' }} />Agitação</span></>;
  } else {
    const full = valsOf(metric, all), m = META[metric], s = valsOf(metric, list);
    const band = baselineBand(full).slice(off);
    const dev = deviations(full, { events: all.map((d) => d.stressor) });
    const runs = dev.status === 'ok' ? dev.value.runs.map((r): [number, number] => [Math.max(0, r.start - off), r.end - off]).filter(([, b]) => b >= 0) : [];
    chart = <TrendChart idle={<><span className="muted">Média no período</span><b>{nf(mean(defs(s)))}</b></>} readout={(i) => <><span className="muted">{xl(i)}</span><b>{s[i] === undefined ? '—' : nf(s[i]!)}</b></>}
      props={{ n, w: W, h: H, label: `${m.name} no período`, xl, series: [{ vals: s, color: m.color }], base: band, runs,
        band: metric === 'energy' ? { lo: list.map((d) => d.energyMin), hi: list.map((d) => d.energyMax), color: m.color } : undefined }} />;
    legend = <><span><i style={{ borderColor: m.color }} />{m.name}</span>{metric === 'energy' && <span><i style={{ borderColor: m.color, opacity: 0.35, borderTopWidth: 8 }} />Do ponto mais baixo ao mais alto do dia</span>}<span><i style={{ borderColor: 'var(--accent)', opacity: 0.3, borderTopWidth: 8 }} />Sua faixa habitual</span></>;
  }

  const devEn = deviations(valsOf('energy', all), { events: all.map((d) => d.stressor) });
  const runTxt = devEn.status === 'ok' && devEn.value.runs.length ? devEn.value.runs.map((r) => `${dm(all[r.start]!)} a ${dm(all[r.end]!)} (${r.end - r.start + 1} dias, ${r.direction > 0 ? 'acima' : 'abaixo'})`).join('; ') : 'nenhuma';
  const reg = sleepRegularity(list);
  const shortN = list.filter((d) => d.shortSleep).length;
  const eps = list.reduce((s, d) => s + d.episodes.length, 0), epDays = list.filter((d) => d.episodes.length).length;
  const comp = completionRate(list), med = medAdherence(list, settings.usesMedication);
  const pairs = list.filter((d) => d.energy !== undefined && d.agitation !== undefined);
  const cEA = pairs.length >= 5 ? corr(pairs.map((d) => d.energy!), pairs.map((d) => d.agitation!)) : NaN;
  const sleepList = list.map((d) => ({ day: parseLocal(d.date).getDate(), bed: d.bedtime ? toHours(d.bedtime, 23) : undefined, wake: d.wakeTime ? toHours(d.wakeTime, 7) : undefined, short: d.shortSleep }));

  return (
    <>
      <div className="sec"><h2>Faixa habitual</h2></div>
      <p className="sub" style={{ margin: '-4px 0 12px' }}>A faixa sombreada é o seu habitual recente; o que sai dela por vários dias seguidos aparece como sequência.</p>
      <div className="chips" style={{ marginBottom: 12 }}>
        {(Object.keys(META) as (keyof typeof META)[]).map((k) => <button key={k} className={`chip sm ${metric === k ? 'sel' : ''}`} aria-pressed={metric === k} onClick={() => setMetric(k)}>{META[k].name}</button>)}
        <button className={`chip sm ${metric === 'all' ? 'sel' : ''}`} aria-pressed={metric === 'all'} onClick={() => setMetric('all')}>Todos</button>
      </div>
      <div className="card">{chart}<div className="legend" style={{ marginTop: 10 }}>{legend}</div><p className="note" style={{ marginTop: 8 }}>Toque ou arraste no gráfico para ver cada dia.</p></div>

      <div className="mason">
        <div className="sec"><h2>Sustentado ou pontual?</h2></div>
        <div className="card"><div className="row" style={{ alignItems: 'flex-start' }}>
          <span className="li" style={{ width: 'auto', padding: 0, minHeight: 0 }}><span className="bub y"><Icon n="layers" s={20} /></span></span>
          <div>
            {devEn.status === 'ok' ? (
              <>
                <div className="row" style={{ gap: 8 }}><b>Energia</b>{devEn.value.runs.length > 0 && <span className="badge y">Sustentado</span>}<span className="badge">{devEn.value.singles.length} pontuais</span></div>
                <p className="sub" style={{ marginTop: 6 }}>Sequências de 4 dias ou mais fora da sua faixa habitual: <b>{runTxt}</b>.</p>
                <p className="sub" style={{ marginTop: 6 }}>Fora delas, houve {devEn.value.singles.length} oscilações isoladas, {devEn.value.withEvent} ligadas a um evento estressante.</p>
              </>
            ) : <p className="sub">Com {devEn.have} de {devEn.need} dias, ainda não dá para separar o que é sustentado do que é pontual.</p>}
          </div></div></div>

        <div className="sec"><h2>Sono</h2></div>
        <div className="card">
          <div className="row between"><div><div className="num">{reg.status === 'ok' ? `±${Math.round(reg.value.bedtimeSdMin)} min` : '—'}</div><div className="muted">variação da hora de dormir</div></div><span className="badge n">{shortN} noites &lt; 6 h 30</span></div>
          <SleepChart list={sleepList} w={wide ? 520 : 346} h={wide ? 210 : 170} />
          <div className="legend" style={{ marginTop: 6 }}><span><i style={{ borderColor: 'var(--night)' }} />Dormir → acordar</span><span><i style={{ borderColor: 'var(--night)', borderTopStyle: 'dashed' }} />Horário habitual</span></div>
        </div>

        <div className="sec"><h2>Pensamentos</h2></div>
        <div className="card">
          <TrendChart idle={<span className="muted">Toque no gráfico</span>} readout={(i) => <span className="muted">{xl(i)}</span>}
            props={{ n, w: wide ? 520 : 346, h: wide ? 210 : 176, label: 'Velocidade dos pensamentos e ruminação', xl, series: [{ vals: list.map((d) => d.speed), color: 'var(--accent)' }, { vals: list.map((d) => d.rumination), color: 'var(--night)', dash: '7 6' }] }} />
          <div className="legend" style={{ marginTop: 6 }}><span><i style={{ borderColor: 'var(--accent)' }} />Velocidade</span><span><i style={{ borderColor: 'var(--night)', borderTopStyle: 'dashed' }} />Ruminação</span></div>
        </div>
      </div>

      <div className="sec"><h2>Em números</h2></div>
      <div className="metrics">
        <div className="card"><div className="eyebrow">Conclusão</div><div className="num" style={{ margin: '8px 0 4px' }}>{comp.status === 'ok' ? `${Math.round(comp.value.rate * 100)}%` : '—'}</div><p className="muted">{comp.status === 'ok' ? `cumpriu o essencial em ${comp.value.yes} de ${comp.samples} dias` : 'ainda poucos registros'}</p></div>
        <div className="card"><div className="eyebrow">Episódios</div><div className="num" style={{ margin: '8px 0 4px' }}>{eps}</div><p className="muted">em {epDays} dias do período</p></div>
        <div className="card"><div className="eyebrow">Medicação</div><div className="num" style={{ margin: '8px 0 4px' }}>{med.status === 'ok' ? `${Math.round(med.value.rate * 100)}%` : '—'}</div><p className="muted">no horário combinado</p></div>
        <div className="card"><div className="eyebrow">Energia × agitação</div><div className="num" style={{ margin: '8px 0 4px', fontSize: '1.3rem' }}>{Number.isNaN(cEA) ? '—' : cEA > 0.5 ? 'Andam juntas' : cEA < -0.3 ? 'Opostas' : 'Variam separadas'}</div><p className="muted">relação no período</p></div>
      </div>
      <p className="note" style={{ margin: '14px 0', textAlign: 'center' }}>Descrições do que foi registrado. Não são diagnóstico.</p>
    </>
  );
}
