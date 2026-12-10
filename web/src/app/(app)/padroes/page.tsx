'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type ReactNode } from 'react';
import {
  EXPOSURES, OUTCOMES, explore, episodeInterval, episodeStats, topFindings, describe,
  type ExposureKey, type OutcomeKey,
} from '@/lib/calculations';
import { COPY } from '@/lib/copy/pt-BR';
import { useDays, useEpisodes, useSettings } from '@/lib/hooks';
import { Icon, Seg, nf } from '@/components/ui';
import type { DayRecord, Episode } from '@/types';

const OUT_LABEL: Record<string, string> = { completed: 'Concluí como queria', interrupted: 'Interrompi', not_completed: 'Não consegui concluir' };
const lc = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const hasData = (d: DayRecord): boolean => d.energy !== undefined || d.mood !== undefined;

function Gate({ need, have, unit, what }: { need: number; have: number; unit: string; what: string }): ReactNode {
  return (
    <div className="card tint"><div className="eyebrow">{COPY.analysis.gathering}</div><h2 className="title" style={{ margin: '8px 0' }}>{have} de {need} {unit}</h2>
      <div className="bar" style={{ margin: '10px 0' }}><i style={{ width: `${Math.min(100, (have / need) * 100)}%` }} /></div>
      <p className="sub">{what} Com poucos dias, qualquer comparação seria só ruído.</p></div>
  );
}

function Episodios({ eps, days }: { eps: Episode[]; days: DayRecord[] }): ReactNode {
  const { settings } = useSettings();
  const r = episodeStats(eps, days);
  if (r.status !== 'ok') return <Gate need={5} have={r.have} unit="episódios" what="Os padrões de episódios aparecem a partir de 5 registros." />;
  const s = r.value, rows = Object.keys(s.soughtByEnergy);
  const mx = Math.max(1, ...rows.flatMap((k) => Object.values(s.soughtByEnergy[k]!)));
  const val = eps.filter((e) => e.sought === 'Validação'), valNo = val.filter((e) => e.outcome === 'not_completed').length;
  const oth = eps.filter((e) => e.sought && e.sought !== 'Validação' && e.sought !== 'Não informado'), othNo = oth.filter((e) => e.outcome === 'not_completed').length;
  const intv = settings.showEpisodeInterval ? episodeInterval(eps) : null;
  const ocs = ['completed', 'interrupted', 'not_completed'] as const, ocol = ['var(--accent)', 'var(--sun)', 'var(--sand)'];
  return (
    <>
      <div className="metrics">
        <div className="card"><div className="eyebrow">Episódios</div><div className="num" style={{ margin: '8px 0 2px' }}>{s.count}</div><p className="muted">no período</p></div>
        <div className="card"><div className="eyebrow">Urgência média</div><div className="num" style={{ margin: '8px 0 2px' }}>{nf(s.meanUrgency)}</div><p className="muted">de 5</p></div>
      </div>
      <div className="card night" style={{ marginTop: 12 }}><div className="eyebrow">Horário mais comum</div><div className="row between" style={{ marginTop: 6 }}><b style={{ font: '500 1.5rem var(--serif)' }}>{s.topBucket}</b></div></div>
      <div className="sec"><h2>O que vinha antes</h2></div>
      <div className="card">
        {s.beforeFrequency.slice(0, 6).map((b) => (
          <div key={b.label} style={{ margin: '10px 0' }}><div className="row between"><span>{b.label}</span><span className="muted">{Math.round(b.share * 100)}% dos episódios</span></div><div className="bar" style={{ marginTop: 6 }}><i style={{ width: `${b.share * 100}%` }} /></div></div>
        ))}
        <div className="banner" style={{ marginTop: 12 }}><Icon n="info" s={20} /><span>Sono curto no dia anterior: <b>{Math.round(s.shortSleepPrevShare * 100)}%</b> dos episódios, contra <b>{Math.round(s.shortSleepAllShare * 100)}%</b> de todos os dias.</span></div>
      </div>
      <div className="sec"><h2>O que eu buscava × energia do dia</h2></div>
      <div className="card">
        <div className="hm"><span /><span className="h">Baixa</span><span className="h">Média</span><span className="h">Alta</span>
          {rows.map((k) => (
            <div key={k} style={{ display: 'contents' }}><span style={{ fontWeight: 600 }}>{k}</span>
              {(['low', 'mid', 'high'] as const).map((b) => { const v = s.soughtByEnergy[k]![b]; return <div key={b} className="c" style={v ? { background: `color-mix(in srgb, var(--sand) ${20 + (v / mx) * 65}%, transparent)`, color: 'var(--ink)' } : undefined}>{v || ''}</div>; })}</div>
          ))}
        </div>
        <p className="note" style={{ marginTop: 10 }}>Se a função muda conforme o estado, as linhas se concentram em colunas diferentes.</p>
      </div>
      <div className="sec"><h2>Como terminaram</h2></div>
      <div className="card">
        <div style={{ display: 'flex', height: 16, borderRadius: 8, overflow: 'hidden', gap: 2 }}>{ocs.map((o, i) => <i key={o} style={{ flex: s.outcomes[o] || 0.001, background: ocol[i] }} />)}</div>
        <div className="legend" style={{ marginTop: 10 }}>{ocs.map((o, i) => <span key={o}><i style={{ borderColor: ocol[i], borderTopWidth: 8 }} />{OUT_LABEL[o]} · {s.outcomes[o] ?? 0}</span>)}</div>
        {val.length > 0 && <p className="sub" style={{ marginTop: 12 }}>Em busca de <b>validação</b>, {valNo} de {val.length} não chegaram a concluir; nos demais, {othNo} de {oth.length}.</p>}
      </div>
      {intv?.status === 'ok' && <div className="card flat" style={{ marginTop: 12 }}><div className="eyebrow">Intervalo entre episódios</div><p className="sub" style={{ marginTop: 6 }}>Mediana de {Math.round(intv.value.medianDays)} dias entre um e outro. Descrição, não meta.</p></div>}
      <p className="note" style={{ margin: '14px 0', textAlign: 'center' }}>{COPY.analysis.disclaimer}</p>
    </>
  );
}

function Explorar({ days }: { days: DayRecord[] }): ReactNode {
  const [e, setE] = useState<ExposureKey>('shortSleep');
  const [o, setO] = useState<OutcomeKey>('energy');
  const [lag, setLag] = useState<0 | 1 | 2>(1);
  const first = days.findIndex(hasData);
  const span = first < 0 ? [] : days.slice(first);
  const have = span.filter(hasData).length;
  if (have < 21) return <Gate need={21} have={have} unit="dias" what="O Explorar compara dias com e sem cada situação." />;
  const r = explore(span, e, o, lag), top = topFindings(span).slice(0, 3), ep = o === 'episodeDay';
  const bars = r.status === 'ok' ? ([['Com', r.value.withMean, r.value.nWith, 'var(--accent)'], ['Sem', r.value.withoutMean, r.value.nWithout, 'var(--line2)']] as const) : [];
  const chip = (label: string, on: boolean, fn: () => void): ReactNode => <button key={label} className={`chip sm ${on ? 'sel' : ''}`} aria-pressed={on} onClick={fn}>{label}</button>;
  return (
    <>
      <div className="sect" style={{ marginTop: 0 }}>Quando houve</div>
      <div className="chips">{(Object.keys(EXPOSURES) as ExposureKey[]).map((k) => chip(EXPOSURES[k].label, e === k, () => setE(k)))}</div>
      <div className="sect">O que observar</div>
      <div className="chips">{(Object.keys(OUTCOMES) as OutcomeKey[]).map((k) => chip(OUTCOMES[k].label, o === k, () => setO(k)))}</div>
      <div className="sect">Quando olhar</div>
      <Seg label="Defasagem" value={lag} onChange={setLag}
        options={[[0, 'No mesmo dia'], [1, 'No dia seguinte'], [2, '2 dias depois']] as const} />
      <div className="card" style={{ marginTop: 16 }}>
        <div className="eyebrow">Resultado</div>
        {r.status === 'ok' ? (
          <>
            {bars.map(([t, v, k, c]) => (
              <div key={t} style={{ margin: '14px 0' }}><div className="row between"><b>{t} {lc(EXPOSURES[e].label)}</b><span className="num" style={{ fontSize: '1.4rem' }}>{nf(v, ep ? 0 : 1)}{ep ? '%' : ''}</span></div>
                <div className="bar" style={{ margin: '8px 0 4px' }}><i style={{ width: `${Math.max(2, Math.min(100, (v / (ep ? 100 : 5)) * 100))}%`, background: c }} /></div><span className="muted">{k} dias</span></div>
            ))}
            <p className="sub">{describe.explore(e, o, lag, r.value)}</p>
          </>
        ) : <div className="banner" style={{ marginTop: 10 }}><Icon n="info" s={20} /><span>Poucos dias em um dos grupos ({r.have} de {r.need}). Leia com cautela e registre por mais tempo.</span></div>}
      </div>
      <div className="sec"><h2>Combinações que mais se destacaram</h2></div>
      <div className="list">{top.map((f, i) => (
        <button key={`${f.exposure}${f.outcome}${f.lag}`} className="li" onClick={() => { setE(f.exposure); setO(f.outcome); setLag(f.lag); }}>
          <span className={`bub ${i ? 'n' : 'y'}`}><Icon n="compass" s={18} /></span>
          <span className="grow"><b>{EXPOSURES[f.exposure].label}</b><small>{OUTCOMES[f.outcome].label.toLowerCase()} · {['mesmo dia', 'dia seguinte', '2 dias depois'][f.lag]} · {f.effect > 0 ? 'mais' : 'menos'}</small></span><Icon n="right" s={18} />
        </button>))}</div>
      <p className="note" style={{ margin: '14px 0', textAlign: 'center' }}>“Coincidiu com” não é “causou”. Com poucos dias, padrões podem ser acaso.</p>
    </>
  );
}

function Inner(): ReactNode {
  const router = useRouter();
  const aba = useSearchParams().get('aba') === 'explorar' ? 'explorar' : 'episodios';
  const days = useDays(60);
  const eps = useEpisodes(60);
  if (!days || !eps) return <div aria-busy="true" />;
  return (
    <>
      <div className="hdr"><div className="eyebrow">Padrões</div></div>
      <h1 className="title-lg">O que se repete</h1>
      <div className="seg" style={{ margin: '18px 0 14px' }}>
        <button type="button" className={aba === 'episodios' ? 'on' : ''} aria-current={aba === 'episodios' ? 'page' : undefined} onClick={() => router.replace('/padroes?aba=episodios')}>Episódios</button>
        <button type="button" className={aba === 'explorar' ? 'on' : ''} aria-current={aba === 'explorar' ? 'page' : undefined} onClick={() => router.replace('/padroes?aba=explorar')}>Explorar</button>
      </div>
      <div id="pn">{aba === 'episodios' ? <Episodios eps={eps} days={days} /> : <Explorar days={days} />}</div>
    </>
  );
}

export default function PadroesPage(): ReactNode {
  return <Suspense fallback={<div aria-busy="true" />}><Inner /></Suspense>;
}
