'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ReactNode } from 'react';
import { COPY, emotionLabels } from '@/lib/copy/pt-BR';
import { parseLocal, todayLocal } from '@/lib/dates';
import { db } from '@/lib/db';
import { Icon, pad } from '@/components/ui';
import { useUi } from '@/components/AppShell';
import type { Slot } from '@/types';

const SLOT: Record<Slot, string> = { morning: 'Manhã', midday: 'Meio do dia', evening: 'Noite' };
const CHECKIN: Record<Slot, string> = { morning: COPY.home.checkInMorning, midday: COPY.home.checkInMidday, evening: COPY.home.checkInEvening };
const REL = COPY.scale.labels;
const w = (v: number | undefined): string => (v === undefined ? '—' : (REL[v - 1] ?? '—'));
const yn = (v: boolean | undefined): string => (v === undefined ? '—' : v ? 'sim' : 'não');

export default function DiaPage(): ReactNode {
  const router = useRouter();
  const { openEpisode } = useUi();
  const { date } = useParams<{ date: string }>();
  const data = useLiveQuery(async () => ({
    cis: await db().checkIns.where('date').equals(date).toArray(),
    eps: await db().episodes.where('date').equals(date).toArray(),
    notes: (await db().notes.toArray()).filter((n) => n.date === date),
  }), [date]);
  if (!data) return <div aria-busy="true" />;
  const label = parseLocal(date).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase());
  const order: Slot[] = ['morning', 'midday', 'evening'];
  const cis = order.map((s) => data.cis.find((c) => c.slot === s)).filter((c) => c !== undefined);
  const sleep = cis.map((c) => c.answers.sleep).find((s) => s?.bedtime);
  const ev = cis.find((c) => c.slot === 'evening')?.answers;
  // Períodos sem check-in num dia válido até hoje: dá para registrar depois (o check-in aceita `?data=`).
  const missing = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= todayLocal() ? order.filter((s) => !cis.some((c) => c.slot === s)) : [];

  return (
    <>
      <div className="hdr"><div className="row"><button className="ib" aria-label="Voltar" onClick={() => router.push('/historico')} style={{ marginLeft: -10 }}><Icon n="left" s={24} /></button><div className="eyebrow">Dia</div></div></div>
      <h1 className="title-lg">{label}</h1>

      {cis.length === 0 && data.eps.length === 0 && data.notes.length === 0 && <div className="card flat" style={{ marginTop: 16 }}><p className="sub">Nenhum registro neste dia.</p></div>}
      {sleep && <div className="card night" style={{ marginTop: 16 }}><div className="eyebrow">Sono</div><div className="row between" style={{ marginTop: 6 }}><b style={{ font: '500 1.5rem var(--serif)' }}>{sleep.bedtime} → {sleep.wakeTime}</b><span className="muted">descanso {w(sleep.rest)}</span></div></div>}
      {cis.length > 0 && (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="eyebrow" style={{ marginBottom: 4 }}>Humor, energia e agitação</div>
          {cis.map((c) => (
            <div key={c.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="row between"><b>{SLOT[c.slot]}</b><Link className="link" href={`/check-in?data=${date}&slot=${c.slot}`} aria-label={`Editar ${CHECKIN[c.slot].toLowerCase()}`}>Editar</Link></div>
              <div className="muted">Humor {w(c.answers.mood?.value)} · Energia {w(c.answers.energy?.energy)} · Agitação {w(c.answers.energy?.agitation)}</div>
              {emotionLabels(c.answers.mood?.emotions).length > 0 && <div className="sub" style={{ marginTop: 2 }}>Emoções: {emotionLabels(c.answers.mood?.emotions).join(', ')}</div>}
              {c.answers.mood?.extra && <div className="sub" style={{ marginTop: 2 }}>Também presente: {c.answers.mood.extra}</div>}
            </div>
          ))}
        </div>
      )}
      {missing.length > 0 && (
        <div className="card flat" style={{ marginTop: 12 }}>
          <div className="eyebrow">Sem check-in</div>
          <div className="row" style={{ gap: 20, flexWrap: 'wrap', marginTop: 4 }}>
            {missing.map((s) => <Link key={s} className="link" href={`/check-in?data=${date}&slot=${s}`} aria-label={`Registrar ${CHECKIN[s].toLowerCase()}`}>{SLOT[s]}</Link>)}
          </div>
        </div>
      )}
      {ev && (
        <div className="card" style={{ marginTop: 12 }}><div className="eyebrow">Pensamentos e rotina</div>
          <p className="sub" style={{ marginTop: 6 }}>Velocidade {w(ev.cognition?.speed)} · ruminação {w(ev.cognition?.rumination)}.<br />
            Cumpriu o essencial: {ev.behavior?.completion === 'yes' ? 'sim' : ev.behavior?.completion === 'partial' ? 'em parte' : ev.behavior?.completion === 'no' ? 'não' : '—'}. Medicação: {yn(ev.routine?.medTaken)}. Exercício: {yn(ev.routine?.exercised)}. Evento estressante: {yn(ev.routine?.stressor)}.</p></div>
      )}
      {data.eps.length > 0 && (
        <>
          <div className="sec"><h2>Episódios</h2></div>
          {data.eps.map((e) => (
            <button key={e.id} type="button" className="card warm" style={{ marginBottom: 10, display: 'block', width: '100%', textAlign: 'left' }} onClick={() => openEpisode({ episode: e })} aria-label={`Editar episódio das ${pad(new Date(e.occurredAt).getHours())}:${pad(new Date(e.occurredAt).getMinutes())}`}>
              <div className="row between"><b>{pad(new Date(e.occurredAt).getHours())}:{pad(new Date(e.occurredAt).getMinutes())} · urgência {e.urgency}/5</b>{e.outcome && <span className="badge s">{({ completed: 'Concluí', interrupted: 'Interrompi', not_completed: 'Não concluí' })[e.outcome]}</span>}</div>
              <p className="sub" style={{ marginTop: 6 }}>Antes: {e.before.join(', ') || 'não informado'}.<br />Buscava: {e.sought ?? '—'}. Depois: {e.after ?? '—'}.</p>
            </button>
          ))}
        </>
      )}
      {data.notes.length > 0 && (
        <>
          <div className="sec"><h2>Caderno</h2></div>
          {data.notes.map((n) => <Link key={n.id} className="ncard" href={`/caderno?id=${n.id}&de=${date}`}><h3>{n.title || 'Sem título'}</h3><p className="clamp">{n.text}</p></Link>)}
        </>
      )}
      <div style={{ height: 14 }} />
      <Link className="btn ghost" href={`/caderno?nova=1&data=${date}&de=${date}`}><Icon n="book" s={18} /> Escrever uma nota</Link>
    </>
  );
}
