'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { COPY } from '@/lib/copy/pt-BR';
import { parseLocal, todayLocal } from '@/lib/dates';
import { useDays } from '@/lib/hooks';
import { Icon, Seg, ViewSwitch, fmtDur, ramp } from '@/components/ui';
import type { DayRecord } from '@/types';

type Metric = 'energy' | 'mood' | 'agitation';
type Filter = 'ep' | 'st' | 'sh' | 'md';
const LAB = COPY.scale.labels;
const fmtLong = (d: DayRecord): string => parseLocal(d.date).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

export default function HistoricoPage(): ReactNode {
  const router = useRouter();
  const days = useDays(60);
  const noteDays = useLiveQuery(async () => new Set((await db().notes.toArray()).map((n) => n.date)), []);
  const [k, setK] = useState<Metric>('energy');
  const [fl, setFl] = useState<Set<Filter>>(new Set());
  if (!days || !noteDays) return <div aria-busy="true" />;

  const today = todayLocal();
  const last = days.slice(-35), pre = (parseLocal(last[0]!.date).getDay() + 6) % 7;
  const dark = document.documentElement.dataset.theme === 'dark', cut = dark ? 4 : 5;
  const test = (d: DayRecord): boolean => (!fl.has('ep') || d.episodes.length > 0) && (!fl.has('st') || !!d.stressor) && (!fl.has('md') || !!d.lateMedication) && (!fl.has('sh') || !!d.shortSleep);
  const rows = [...days].reverse().filter((d) => (d.energy !== undefined || d.mood !== undefined || d.episodes.length > 0) && test(d)).slice(0, 14);
  const flip = (f: Filter): void => setFl((s) => { const n = new Set(s); if (n.has(f)) n.delete(f); else n.add(f); return n; });
  const word = (d: DayRecord): string => { const v = d[k]; return v === undefined ? 'sem registro' : (LAB[Math.min(5, Math.max(1, Math.round(v))) - 1] ?? '').toLowerCase(); };

  return (
    <>
      <div className="hdr"><div className="eyebrow">Histórico</div></div>
      <h1 className="title-lg">Seus dias</h1>
      <div style={{ marginTop: 16 }}><ViewSwitch on="h" /></div>
      <Seg label="Medida do calendário" value={k} onChange={setK} style={{ margin: '0 0 12px' }}
        options={[['energy', 'Energia'], ['mood', 'Humor'], ['agitation', 'Agitação']] as const} />
      <div className="cols2"><div>
        <div className="card">
          <div className="cal" role="group" aria-label="Calendário dos últimos dias">
            {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((w, i) => <span key={i} className="wd">{w}</span>)}
            {Array.from({ length: pre }, (_, i) => <span key={`e${i}`} className="empty" />)}
            {last.map((d) => {
              const v = d[k];
              return (
                <button key={d.date} className={d.date === today ? 'today' : ''} onClick={() => router.push(`/historico/${d.date}`)}
                  style={{ background: v === undefined ? 'var(--line)' : ramp(v), color: v !== undefined && Math.round(v) >= cut ? 'var(--accent-ink)' : 'var(--ink)' }}
                  aria-label={`${fmtLong(d)}: ${word(d)}${d.episodes.length ? ', com episódio' : ''}${noteDays.has(d.date) ? ', com nota' : ''}`}>
                  {parseLocal(d.date).getDate()}
                  {(d.episodes.length > 0 || noteDays.has(d.date)) && <span className="mk">{d.episodes.length > 0 && <i />}{noteDays.has(d.date) && <i className="nt" />}</span>}
                </button>
              );
            })}
          </div>
          <div className="row between" style={{ marginTop: 12 }}><span className="muted">Menos</span><div style={{ display: 'flex', gap: 3 }}>{[1, 2, 3, 4, 5].map((v) => <i key={v} style={{ width: 22, height: 8, borderRadius: 4, background: ramp(v) }} />)}</div><span className="muted">Mais</span></div>
          <p className="note" style={{ marginTop: 8 }}><span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: 'var(--sand)', marginRight: 6 }} />Ponto: episódio. <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', border: '1.5px solid currentColor', margin: '0 6px 0 4px' }} />Anel: nota no Caderno. Escala neutra: mais alto não é melhor nem pior.</p>
        </div>
      </div><div>
        <div className="sec"><h2>Lista</h2></div>
        <div className="chips" style={{ marginBottom: 6 }}>
          {([['ep', 'Episódio'], ['st', 'Estressor'], ['sh', 'Sono curto'], ['md', 'Medicação atrasada']] as const).map(([f, t]) => <button key={f} className={`chip sm ${fl.has(f) ? 'sel' : ''}`} aria-pressed={fl.has(f)} onClick={() => flip(f)}>{t}</button>)}
        </div>
        <div>
          {rows.length ? rows.map((d) => (
            <button key={d.date} className="dayrow" onClick={() => router.push(`/historico/${d.date}`)}>
              <div style={{ width: 46, textAlign: 'center' }}><div style={{ font: '500 1.4rem var(--serif)' }}>{parseLocal(d.date).getDate()}</div><div className="muted" style={{ textTransform: 'uppercase', fontSize: '.62rem', letterSpacing: '.1em' }}>{parseLocal(d.date).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</div></div>
              <div className="grow"><div className="mini" aria-hidden="true">{[d.mood, d.energy, d.agitation].map((v, i) => <i key={i} style={{ height: 6 + (v ?? 1) * 4 }} />)}</div>
                <div className="muted" style={{ marginTop: 4 }}>{d.sleepHours ? `${fmtDur(d.sleepHours)} de sono` : 'sem sono registrado'}{d.stressor ? ' · estressor' : ''}</div></div>
              {d.episodes.length > 0 && <span className="badge s">episódio</span>}<Icon n="right" s={18} />
            </button>
          )) : <p className="sub" style={{ padding: '16px 4px' }}>Nenhum dia com esses filtros.</p>}
        </div>
      </div></div>
    </>
  );
}
