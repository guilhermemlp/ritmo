'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { COPY } from '@/lib/copy/pt-BR';
import { addDays, parseLocal, todayLocal } from '@/lib/dates';
import { useDaysRange, useEarliestDate } from '@/lib/hooks';
import { Icon, Seg, ViewSwitch, fmtDur, ramp } from '@/components/ui';
import type { DayRecord, LocalDate } from '@/types';

type Metric = 'energy' | 'mood' | 'agitation';
type Filter = 'ep' | 'st' | 'sh' | 'md';
const LAB = COPY.scale.labels;
const fmtLong = (d: DayRecord): string => parseLocal(d.date).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtDate = (d: LocalDate): string => parseLocal(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Lista: quantos dias mostrar por vez, e quantos dias buscar no banco a cada passo para trás. */
const PAGE = 20;
const CHUNK = 120;

// ---------- meses (calendário) ----------
type Month = string; // 'AAAA-MM'
const monthOf = (d: LocalDate): Month => d.slice(0, 7);
const shiftMonth = (m: Month, n: number): Month => {
  const [y, mo] = m.split('-').map(Number) as [number, number];
  const t = new Date(y, mo - 1 + n, 1);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
};
const monthRange = (m: Month, today: LocalDate): { from: LocalDate; to: LocalDate } => {
  const from = `${m}-01`, last = addDays(`${shiftMonth(m, 1)}-01`, -1);
  return { from, to: last < today ? last : today };
};
const monthName = (m: Month): string => parseLocal(`${m}-01`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());

/** Medida, filtros e mês ficam na sessão: abrir um dia e voltar não desfaz a navegação. */
const KEY = 'ritmo-historico';
interface ViewState { k: Metric; fl: Filter[]; month?: Month }
const readState = (): ViewState | null => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as ViewState | null; } catch { return null; } };

function Calendar({ month, k, today, earliest, noteDays, onMonth, onOpen }: {
  month: Month; k: Metric; today: LocalDate; earliest: LocalDate; noteDays: Set<string>;
  onMonth: (m: Month) => void; onOpen: (d: LocalDate) => void;
}): ReactNode {
  const days = useDaysRange(monthRange(month, today));
  const dark = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark', cut = dark ? 4 : 5;
  const first = monthOf(earliest), last = monthOf(today);
  const word = (d: DayRecord): string => { const v = d[k]; return v === undefined ? 'sem registro' : (LAB[Math.min(5, Math.max(1, Math.round(v))) - 1] ?? '').toLowerCase(); };
  const pre = (parseLocal(`${month}-01`).getDay() + 6) % 7;
  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 10 }}>
        <button className="ib" aria-label="Mês anterior" disabled={month <= first} onClick={() => onMonth(shiftMonth(month, -1))}><Icon n="left" s={20} /></button>
        <input type="month" aria-label="Ir para o mês" min={first} max={last} value={month}
          onChange={(e) => { const v = e.target.value; if (v && v >= first && v <= last) onMonth(v); }}
          style={{ height: 40, borderRadius: 10, border: '1px solid var(--line2)', background: 'var(--surface)', color: 'var(--ink)', padding: '0 10px', font: '600 .9rem var(--sans)' }} />
        <button className="ib" aria-label="Próximo mês" disabled={month >= last} onClick={() => onMonth(shiftMonth(month, 1))}><Icon n="right" s={20} /></button>
      </div>
      <div className="cal" role="group" aria-label={`Calendário de ${monthName(month)}`}>
        {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((w, i) => <span key={i} className="wd">{w}</span>)}
        {Array.from({ length: pre }, (_, i) => <span key={`e${i}`} className="empty" />)}
        {(days ?? []).map((d) => {
          const v = d[k];
          return (
            <button key={d.date} className={d.date === today ? 'today' : ''} onClick={() => onOpen(d.date)}
              style={{ background: v === undefined ? 'var(--line)' : ramp(v), color: v !== undefined && Math.round(v) >= cut ? 'var(--accent-ink)' : 'var(--ink)' }}
              aria-label={`${fmtLong(d)}: ${word(d)}${d.paused ? ', dia de folga' : ''}${d.episodes.length ? ', com episódio' : ''}${noteDays.has(d.date) ? ', com nota' : ''}`}>
              {parseLocal(d.date).getDate()}
              {(d.episodes.length > 0 || noteDays.has(d.date)) && <span className="mk">{d.episodes.length > 0 && <i />}{noteDays.has(d.date) && <i className="nt" />}</span>}
            </button>
          );
        })}
      </div>
      <div className="row between" style={{ marginTop: 12 }}><span className="muted">Menos</span><div style={{ display: 'flex', gap: 3 }}>{[1, 2, 3, 4, 5].map((v) => <i key={v} style={{ width: 22, height: 8, borderRadius: 4, background: ramp(v) }} />)}</div><span className="muted">Mais</span></div>
      <p className="note" style={{ marginTop: 8 }}><span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: 'var(--sand)', marginRight: 6 }} />Ponto: episódio. <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', border: '1.5px solid currentColor', margin: '0 6px 0 4px' }} />Anel: nota no Caderno. Escala neutra: mais alto não é melhor nem pior.</p>
    </div>
  );
}

export default function HistoricoPage(): ReactNode {
  const router = useRouter();
  const today = todayLocal();
  const earliestRaw = useEarliestDate();
  const noteDays = useLiveQuery(async () => new Set((await db().notes.toArray()).map((n) => n.date)), []);
  const [k, setK] = useState<Metric>('energy');
  const [fl, setFl] = useState<Set<Filter>>(new Set());
  const [month, setMonth] = useState<Month>(monthOf(today));
  const [restored, setRestored] = useState(false);
  // Lista: dias buscados para trás (cresce aos poucos) e quantas linhas aparecem.
  const [span, setSpan] = useState(CHUNK);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    const s = readState();
    if (s) { setK(s.k); setFl(new Set(s.fl)); if (s.month) setMonth(s.month); }
    setRestored(true);
  }, []);
  useEffect(() => { if (restored) sessionStorage.setItem(KEY, JSON.stringify({ k, fl: [...fl], month } satisfies ViewState)); }, [restored, k, fl, month]);

  // Sem registro nenhum, o histórico começa hoje.
  const earliest = earliestRaw === null ? today : earliestRaw;
  const spanFrom = addDays(today, -(span - 1));
  const from = earliest && spanFrom < earliest ? earliest : spanFrom;
  const days = useDaysRange({ from, to: today });
  const reachedStart = !!earliest && from <= earliest;

  const test = (d: DayRecord): boolean => (!fl.has('ep') || d.episodes.length > 0) && (!fl.has('st') || !!d.stressor) && (!fl.has('md') || !!d.lateMedication) && (!fl.has('sh') || !!d.shortSleep);
  const matching = days ? [...days].reverse().filter((d) => (d.energy !== undefined || d.mood !== undefined || d.episodes.length > 0) && test(d)) : [];

  // Faltam linhas para preencher a página e ainda há dias mais antigos: busca mais um trecho.
  // Assim os filtros valem para todo o histórico, sem carregar tudo de uma vez.
  const needMore = !!days && matching.length < shown && !reachedStart;
  useEffect(() => { if (needMore) setSpan((s) => s + CHUNK); }, [needMore, span]);

  if (earliestRaw === undefined || !noteDays || !earliest) return <div aria-busy="true" />;

  const flip = (f: Filter): void => { setFl((s) => { const n = new Set(s); if (n.has(f)) n.delete(f); else n.add(f); return n; }); setShown(PAGE); };
  const open = (d: LocalDate): void => router.push(`/historico/${d}`);
  const rows = matching.slice(0, shown);
  const year = parseLocal(today).getFullYear();

  return (
    <>
      <div className="hdr"><div className="eyebrow">Histórico</div></div>
      <h1 className="title-lg">Seus dias</h1>
      <p className="sub" style={{ marginTop: 6 }}>Registros desde {fmtDate(earliest)}.</p>
      <div style={{ marginTop: 16 }}><ViewSwitch on="h" /></div>
      <Seg label="Medida do calendário" value={k} onChange={setK} style={{ margin: '0 0 12px' }}
        options={[['energy', 'Energia'], ['mood', 'Humor'], ['agitation', 'Agitação']] as const} />
      <div className="cols2"><div>
        <Calendar month={month} k={k} today={today} earliest={earliest} noteDays={noteDays} onMonth={setMonth} onOpen={open} />
      </div><div>
        <div className="sec"><h2>Lista</h2></div>
        <div className="chips" role="group" aria-label="Filtrar dias" style={{ marginBottom: 6 }}>
          {([['ep', 'Episódio'], ['st', 'Estressor'], ['sh', 'Sono curto'], ['md', 'Medicação atrasada']] as const).map(([f, t]) => <button key={f} className={`chip sm ${fl.has(f) ? 'sel' : ''}`} aria-pressed={fl.has(f)} onClick={() => flip(f)}>{t}</button>)}
        </div>
        <div>
          {rows.map((d) => {
            const x = parseLocal(d.date);
            return (
              <button key={d.date} className="dayrow" onClick={() => open(d.date)} aria-label={`${fmtLong(d)}${x.getFullYear() !== year ? ` de ${x.getFullYear()}` : ''}`}>
                <div style={{ width: 46, textAlign: 'center' }}><div style={{ font: '500 1.4rem var(--serif)' }}>{x.getDate()}</div><div className="muted" style={{ textTransform: 'uppercase', fontSize: '.62rem', letterSpacing: '.1em' }}>{x.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}{x.getFullYear() !== year ? ` ${String(x.getFullYear()).slice(2)}` : ''}</div></div>
                <div className="grow"><div className="mini" aria-hidden="true">{[d.mood, d.energy, d.agitation].map((v, i) => <i key={i} style={{ height: 6 + (v ?? 1) * 4 }} />)}</div>
                  <div className="muted" style={{ marginTop: 4 }}>{x.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')} · {d.sleepHours ? `${fmtDur(d.sleepHours)} de sono` : 'sem sono registrado'}{d.stressor ? ' · estressor' : ''}</div></div>
                {d.episodes.length > 0 && <span className="badge s">episódio</span>}<Icon n="right" s={18} />
              </button>
            );
          })}
          <div role="status" style={{ padding: '14px 4px' }}>
            {/* Há mais para ver (já carregado, ou dias mais antigos ainda não buscados). */}
            {matching.length > shown || (!!days && !needMore && !reachedStart)
              ? <button className="btn" onClick={() => setShown((n) => n + PAGE)}>Mostrar mais dias</button>
              : needMore || !days
                ? <p className="sub" aria-busy="true">Buscando dias mais antigos…</p>
                : <p className="sub">{matching.length ? `${matching.length} ${matching.length === 1 ? 'dia' : 'dias'}${fl.size ? ' com esses filtros' : ''}, de ${fmtDate(earliest)} até hoje.` : fl.size ? 'Nenhum dia com esses filtros em todo o histórico.' : 'Nenhum dia com registro ainda.'}</p>}
          </div>
        </div>
      </div></div>
    </>
  );
}
