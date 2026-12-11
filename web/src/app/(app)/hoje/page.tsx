'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { sleepRegularity } from '@/lib/calculations';
import { COPY } from '@/lib/copy/pt-BR';
import { useUi } from '@/components/AppShell';
import { addDays, parseLocal, todayLocal } from '@/lib/dates';
import { db, endPause, persistStorage } from '@/lib/db';
import { useDays, useNotes } from '@/lib/hooks';
import { useSyncStatus } from '@/lib/sync/useSync';
import { Dial, Icon, Spark, fmtDur, toHours } from '@/components/ui';
import type { DayRecord, Slot } from '@/types';

const REL = COPY.scale.labels;
const word = (v: number | undefined): string => (v === undefined ? '—' : (REL[Math.min(5, Math.max(1, Math.round(v))) - 1] ?? '—'));
const slotFor = (h: number): Slot => (h < 12 ? 'morning' : h >= 18 ? 'evening' : 'midday');
const NAME: Record<Slot, string> = { morning: COPY.home.checkInMorning, midday: COPY.home.checkInMidday, evening: COPY.home.checkInEvening };
/** Último dia (fora de folga) com valor registrado: o valor (mediana daquele dia) e a data. */
const lastOf = (days: DayRecord[], k: 'mood' | 'energy' | 'agitation'): { v: number; date: string } | undefined => {
  const d = [...days].reverse().find((x) => !x.paused && x[k] !== undefined);
  return d ? { v: d[k]!, date: d.date } : undefined;
};
/** A partir de quantos dias sem registro o último valor aparece como desatualizado. */
const STALE_DAYS = 3;
const ago = (date: string, today: string): number => Math.round((parseLocal(today).getTime() - parseLocal(date).getTime()) / 86_400_000);
const dmShort = (date: string): string => { const x = parseLocal(date); return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`; };

export default function HojePage(): ReactNode {
  const { brand } = useUi();
  const days = useDays(30);
  const notes = useNotes();
  const syncOn = !!useSyncStatus().config?.enabled;
  const today = todayLocal();
  const cis = useLiveQuery(() => db().checkIns.where('date').equals(todayLocal()).toArray(), []);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); void persistStorage(); const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);
  if (!days || !cis || !notes || !now) return <div aria-busy="true" />;

  const hf = now.getHours() + now.getMinutes() / 60;
  const next = slotFor(now.getHours());
  const cur = cis.find((c) => c.slot === next);
  const doneSlot = (s: Slot): boolean => cis.some((c) => c.slot === s && c.status === 'complete');
  const doneN = (['morning', 'midday', 'evening'] as Slot[]).filter(doneSlot).length;
  const withSleep = [...days].reverse().find((d) => d.bedtime && d.wakeTime);
  const bed = toHours(withSleep?.bedtime, 23), wake = toHours(withSleep?.wakeTime, 7);
  const dur = withSleep?.sleepHours ?? (wake + 24 - bed) % 24;
  const paused = days[days.length - 1]?.paused ?? false;
  const marks = [{ h: wake + 0.7, done: doneSlot('morning') }, { h: 13, done: doneSlot('midday') }, { h: 21.5, done: doneSlot('evening') }];
  const reg = sleepRegularity(days.slice(-7));
  const last = [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const greet = now.getHours() < 5 ? COPY.greet.night : now.getHours() < 12 ? COPY.greet.morning : now.getHours() < 18 ? COPY.greet.afternoon : COPY.greet.evening;
  const dateLabel = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const resume = async (): Promise<void> => {
    for (const p of (await db().pauses.toArray()).filter((x) => x.endDate === undefined || x.endDate >= today)) await endPause(p.id, addDays(today, -1));
  };
  const series = (k: 'mood' | 'energy' | 'agitation'): (number | undefined)[] => days.slice(-7).map((d) => d[k]);

  let main: ReactNode;
  if (paused) main = (<><div className="card tint"><div className="row"><span className="li" style={{ width: 'auto', padding: 0, minHeight: 0 }}><span className="bub"><Icon n="pause" s={20} /></span></span><div><b>{COPY.home.paused}</b><div className="sub">Esses dias não entram nas médias.</div></div></div></div><button className="btn primary" style={{ marginTop: 12 }} onClick={() => void resume()}>Voltar ao {COPY.app.name}</button></>);
  else if (cur?.status === 'draft') main = (<><div className="card"><div className="eyebrow">Rascunho</div><h2 className="title" style={{ margin: '6px 0' }}>Você parou no meio.</h2><p className="sub">Quer continuar de onde parou?</p></div><Link className="btn primary" style={{ marginTop: 12 }} href={`/check-in?slot=${next}`}>{COPY.home.continue}</Link></>);
  else if (cur?.status === 'complete') main = (<div className="card tint"><div className="row"><span className="li" style={{ width: 'auto', padding: 0, minHeight: 0 }}><span className="bub"><Icon n="check" s={20} /></span></span><div className="grow"><b>{NAME[next]} concluído.</b><div className="sub">Você pode ajustar se quiser.</div></div><Link className="link" href={`/check-in?slot=${next}`} aria-label={`Ajustar ${NAME[next].toLowerCase()}`}>Ajustar</Link></div></div>);
  else main = (<><div className="card"><div className="row between"><span className="eyebrow">Próximo</span><span className={`badge ${next === 'evening' ? 'n' : next === 'midday' ? 'y' : ''}`}>{next === 'midday' ? 'opcional' : 'cerca de 1 min'}</span></div><h2 className="title" style={{ margin: '8px 0 2px' }}>{NAME[next]}</h2><p className="sub">{next === 'morning' ? 'Sono, humor e energia.' : next === 'midday' ? 'Só humor, energia e agitação. Opcional.' : 'Fechando o dia com calma.'}</p></div><Link className="btn primary" style={{ marginTop: 12 }} href={`/check-in?slot=${next}`}>{COPY.home.start}</Link></>);

  return (
    <>
      <div className="hdr">
        <Link href="/hoje" className="brand" aria-label={`${brand}: ir para o início`}><i />{brand}</Link>
        <div className="gl">
          <Link className="ib" href="/ajustes" aria-label="Ajustes"><Icon n="sliders" s={21} /></Link>
        </div>
      </div>
      <div className="eyebrow">{dateLabel.replace(/^./, (c) => c.toUpperCase())}</div>
      <h1 className="title-lg" style={{ margin: '4px 0 16px' }}>{greet}</h1>

      <div className="cols2 w">
        <div>
          <div className="card" style={{ padding: '14px 10px 16px' }}>
            <Dial size={248} bed={bed} wake={wake} marks={marks} now={hf} label={`Dia em 24 horas. ${withSleep ? `Sono de ${fmtDur(dur)}` : 'Sono ainda sem registro'}. ${doneN} de 3 registros feitos.`}>
              <div className="eyebrow">Hoje</div><div className="num">{doneN}<span style={{ fontSize: '1.1rem', color: 'var(--mute)' }}>/3</span></div><div className="muted">registros</div>
            </Dial>
            <div className="legend" style={{ justifyContent: 'center', marginTop: 4 }}>
              <span><i style={{ borderColor: 'var(--night)' }} />{withSleep ? `Sono ${fmtDur(dur)}` : 'Sono sem registro'}</span><span><i style={{ borderColor: 'var(--accent)' }} />Check-ins</span><span><i style={{ borderColor: 'var(--sand)' }} />Agora</span>
            </div>
          </div>
          <div style={{ marginTop: 12 }}>{main}</div>
        </div>
        <div>
          {/* Último registro de cada medida, com a data: não é uma avaliação do estado atual. */}
          <div className="sec"><h2>Últimos registros</h2><Link href="/acompanhar">{COPY.nav.track}</Link></div>
          <div className="g3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
            {([['Humor', 'mood', 'var(--accent)'], ['Energia', 'energy', 'var(--sun)'], ['Agitação', 'agitation', 'var(--night)']] as const).map(([t, k, c]) => (
              <div className="card" key={k} style={{ padding: '14px 12px' }}>
                <div className="eyebrow" style={{ fontSize: '.62rem' }}>{t}</div>
                {(() => {
                  const l = lastOf(days, k);
                  if (!l) return <div className="muted" style={{ margin: '6px 0 8px', minHeight: '2.4em' }}>Sem registro em 30 dias</div>;
                  const n = ago(l.date, today), stale = n >= STALE_DAYS;
                  const when = n === 0 ? 'Registrado hoje' : n === 1 ? 'Ontem' : `${dmShort(l.date)} · há ${n} dias`;
                  return (<>
                    <div style={{ font: '500 1.02rem var(--serif)', margin: '6px 0 2px', minHeight: '1.2em', color: stale ? 'var(--mute)' : undefined }}>{word(l.v)}</div>
                    <div className={stale ? 'badge y' : 'muted'} style={{ fontSize: '.68rem', marginBottom: 8, display: 'inline-block' }}>{stale ? `Desatualizado · ${when}` : when}</div>
                  </>);
                })()}
                <Spark vals={series(k)} color={c} w={86} h={28} />
              </div>
            ))}
          </div>

          {reg.status === 'ok' && (
            <>
              <div className="sec"><h2>Para observar</h2></div>
              <div className="card night"><div className="row" style={{ alignItems: 'flex-start' }}>
                <span className="li" style={{ width: 'auto', padding: 0, minHeight: 0 }}><span className="bub n"><Icon n="moon" s={20} /></span></span>
                <div><b>Sono da última semana</b><p className="sub" style={{ marginTop: 2 }}>{Math.round(reg.value.bedtimeSdMin) === 0 ? 'Sua hora de dormir foi a mesma todos os dias.' : `Sua hora de dormir variou ±${Math.round(reg.value.bedtimeSdMin)} min.`} Veja se isso coincide com a sua energia.</p>
                  <Link className="link" style={{ marginTop: 8, display: 'inline-block' }} href="/acompanhar?secao=relacoes&sub=explorar">Ver em Relações</Link></div>
              </div></div>
            </>
          )}

          <div className="sec"><h2>Caderno</h2><Link href="/caderno">Abrir</Link></div>
          <div className="card">
            <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
              <span className="li" style={{ width: 'auto', padding: 0, minHeight: 0 }}><span className="bub y"><Icon n="book" s={20} /></span></span>
              <div className="grow">{last ? (<><div className="eyebrow">Última nota · {new Date(last.createdAt).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')}</div><b style={{ font: '500 1.1rem var(--serif)' }}>{last.title || 'Sem título'}</b><p className="sub clamp" style={{ marginTop: 2 }}>{last.text}</p></>) : <b>{COPY.notebook.empty}</b>}</div>
            </div>
            <Link className="btn" style={{ marginTop: 14 }} href="/caderno?nova=1"><Icon n="edit" s={18} /> Escrever no caderno</Link>
          </div>

          <div className="list" style={{ marginTop: 12 }}>
            <Link className="li" href="/resumo"><span className="bub y"><Icon n="file" s={20} /></span><span className="grow"><b>Resumo para consulta</b><small>PDF gerado no aparelho</small></span><Icon n="right" s={18} /></Link>
            {!paused && <Link className="li" href="/pausa"><span className="bub n"><Icon n="pause" s={20} /></span><span className="grow"><b>Hoje é dia de folga</b><small>Pausar lembretes e médias</small></span><Icon n="right" s={18} /></Link>}
          </div>
          <p className="note" style={{ marginTop: 16 }}>{syncOn ? COPY.privacy.synced : COPY.privacy.local}</p>
        </div>
      </div>
    </>
  );
}
