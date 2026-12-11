'use client';

import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { useUi } from '@/components/AppShell';
import { Dial, Icon, clamp, fmtDur, fmtH, pad, toHours } from '@/components/ui';
import { COPY, tagLabel } from '@/lib/copy/pt-BR';
import { parseLocal, todayLocal } from '@/lib/dates';
import { completeCheckIn, db, getCheckIn, listEpisodes, removeCheckIn, saveBlock } from '@/lib/db';
import { useFactors, useSettings } from '@/lib/hooks';
import type { BlockKey, Rel5, Slot } from '@/types';

const REL = COPY.scale.labels;
type Rec = Record<string, unknown>;
type Item =
  | { t: 'sc'; k: string; l?: string; lo?: string; hi?: string; mid?: string; note?: string }
  | { t: 'seg'; k: string; l: string; opts: [string, unknown][] }
  | { t: 'chips'; k: string; l: string; src?: 'subs' | 'tags'; list?: string[] }
  | { t: 'step'; k: string; l: string; def: number; when?: (b: Rec) => boolean }
  | { t: 'time'; k: string; l: string; def: [number, number]; when?: (b: Rec) => boolean }
  | { t: 'multi'; k: string; l: string; hint?: string; opts: readonly (readonly [string, string])[] }
  | { t: 'var' } | { t: 'sleep' } | { t: 'imp' };
/** `legacy`: detalhe antigo, mostrado só quando o registro já tem esse valor (para ver, mudar ou limpar). */
interface Sel { k: string; l: string; opts: string[]; legacy?: boolean }
interface Cfg { id: BlockKey; n: number; title: string; description: string; opt?: 'impulsivity' | 'routine' | 'cycle'; items: Item[]; sel: Sel[] }

const YN: [string, unknown][] = [['Sim', true], ['Não', false]];
const sc = (k: string, l?: string, lo?: string, hi?: string, mid?: string): Item => ({ t: 'sc', k, l, lo, hi, mid });

function blocks(complete: boolean, usesMed: boolean): Cfg[] {
  const B = COPY.blocks;
  return [
    { id: 'mood', n: 1, title: B.mood.title, description: B.mood.description,
      items: [sc('value'), { t: 'var' }, { t: 'multi', k: 'emotions', l: COPY.emotions.question, hint: COPY.emotions.hint, opts: COPY.emotions.list }], sel: [
      { k: 'extra', l: 'Além do humor predominante, o que mais esteve presente?', opts: ['Alegria', 'Euforia', 'Irritabilidade', 'Tristeza', 'Ansiedade', 'Vazio', 'Calma'], legacy: true },
      // Oscilação fica no chip "Variou bastante"; aqui só a direção, em termos neutros (subir não é melhorar).
      { k: 'course', l: 'O humor teve uma direção ao longo do dia?', opts: ['Subiu ao longo do dia', 'Baixou ao longo do dia'] }] },
    { id: 'energy', n: 2, title: B.energy.title, description: B.energy.description, items: [sc('energy', 'Energia'), sc('agitation', 'Agitação interna'), ...(complete ? [{ ...sc('anxiety', COPY.anxiety.scaleLabel), note: COPY.anxiety.scaleNote } as Item] : []), { t: 'var' }], sel: [
      // A combinação sai das escalas de energia e agitação: só aparece em registros antigos que a têm.
      { k: 'combo', l: 'Como energia e agitação se combinaram?', opts: ['Muita energia sem inquietação', 'Inquietação mesmo cansado', 'As duas altas', 'As duas baixas'], legacy: true },
      { k: 'course', l: 'A energia teve uma direção ao longo do dia?', opts: ['Caiu à tarde', 'Aumentou à noite'] }] },
    { id: 'sleep', n: 3, title: B.sleep.title, description: B.sleep.description, items: [{ t: 'sleep' }, sc('rest', 'Descanso ao acordar', 'Exausto', 'Muito descansado', 'Razoável')], sel: [
      // No modo completo, "acordei várias vezes" já é medido pelo número de despertares.
      { k: 'quality', l: 'O que mais marcou a noite?', opts: ['Dormi bem', 'Dormi pouco sem sentir necessidade de mais', 'Tive dificuldade para pegar no sono', ...(complete ? [] : ['Acordei várias vezes']), 'Acordei muito cedo'] },
      ...(complete ? [{ k: 'awakenings', l: 'Quantas vezes acordou?', opts: ['Nenhuma', '1 vez', '2 vezes', '3 ou mais'] }] : [])] },
    { id: 'cognition', n: 4, title: B.cognition.title, description: B.cognition.description, items: [sc('speed', 'Velocidade dos pensamentos', 'Bem mais lentos', 'Bem mais rápidos'), sc('rumination', 'Ruminação (voltar ao que já aconteceu)', 'Bem menos', 'Bem mais'), sc('focus', 'Dificuldade de concentração', 'Bem menos', 'Bem mais')],
      // Só o que as escalas não medem. Os valores salvos ("Preocupação", "Mente vazia") são os mesmos de antes.
      sel: [{ k: 'main', l: 'Algo mais esteve presente nos pensamentos?', opts: ['Preocupação', 'Mente vazia'] }] },
    { id: 'behavior', n: 5, title: B.behavior.title, description: B.behavior.description, items: [sc('initiation', 'Começar as tarefas', 'Bem mais difícil', 'Bem mais fácil'), sc('sociability', 'Fala e socialização', 'Bem menos', 'Bem mais'), sc('initiative', 'Projetos e iniciativas', 'Bem menos', 'Bem mais'),
      { t: 'seg', k: 'completion', l: 'Cumpriu o essencial do dia?', opts: [['Sim', 'yes'], ['Em parte', 'partial'], ['Não', 'no']] }], sel: [] },
    { id: 'impulsivity', n: 6, opt: 'impulsivity', title: B.impulsivity.title, description: B.impulsivity.description, items: [{ t: 'seg', k: 'had', l: 'Houve algum impulso ou episódio hoje?', opts: YN }, { t: 'imp' }], sel: [] },
    { id: 'routine', n: 7, opt: 'routine', title: B.routine.title, description: B.routine.description, sel: [], items: [
      ...(usesMed ? [{ t: 'seg', k: 'medTaken', l: 'Tomou a medicação como planejado?', opts: YN } as Item] : []),
      ...(complete && usesMed ? [{ t: 'time', k: 'medTime', l: 'Que horas tomou?', def: [8, 0], when: (b: Rec) => b.medTaken === true } as Item] : []),
      { t: 'chips', k: 'substances', l: 'O que você consumiu hoje?', src: 'subs' },
      ...(complete ? [{ t: 'step', k: 'caffeineCups', l: 'Xícaras de café ou similares', def: 2, when: (b: Rec) => ((b.substances as string[] | undefined) ?? []).includes('Cafeína') } as Item,
        { t: 'time', k: 'lastCaffeine', l: 'Horário da última', def: [15, 0], when: (b: Rec) => ((b.substances as string[] | undefined) ?? []).includes('Cafeína') } as Item,
        { t: 'seg', k: 'exercised', l: 'Fez exercício hoje?', opts: YN } as Item] : []),
      { t: 'seg', k: 'stressor', l: 'Houve evento estressante?', opts: YN }, { t: 'chips', k: 'tags', l: 'O que marcou o dia?', src: 'tags' }] },
    { id: 'cycle', n: 8, opt: 'cycle', title: B.cycle.title, description: B.cycle.description, items: [{ t: 'chips', k: 'sensations', l: 'Sensações físicas', list: ['Cólica', 'Dor de cabeça', 'Inchaço', 'Sensibilidade nas mamas', 'Cansaço'] }],
      sel: [{ k: 'phase', l: 'Em que fase você está?', opts: ['Menstruação', 'Folicular', 'Ovulação', 'Lútea', 'Não sei'] }] },
  ];
}

/** Opções de um aprofundamento, mais o valor já salvo quando ele não está mais na lista (registros antigos). */
const optsWith = (s: Sel, cur: unknown): string[] => (typeof cur === 'string' && cur && !s.opts.includes(cur) ? [...s.opts, cur] : s.opts);
const slotFor = (h: number): Slot => (h < 12 ? 'morning' : h >= 18 ? 'evening' : 'midday');
const has = (v: unknown): boolean => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0);

function CheckInInner(): ReactNode {
  const router = useRouter();
  const params = useSearchParams();
  const { toast, openEpisode } = useUi();
  const { settings, ready } = useSettings();
  const factors = useFactors();
  // `?data=AAAA-MM-DD` edita um dia passado (vindo do Histórico). Sem data, inválida ou futura: hoje.
  const today = todayLocal();
  const asked = params.get('data');
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : today;
  const past = date !== today;
  const back = past ? `/historico/${date}` : '/hoje';
  const eps = useLiveQuery(() => listEpisodes({ from: date, to: date }), [date]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [open, setOpen] = useState<BlockKey | null>(null);
  const [sl, setSl] = useState<{ bed: number; wake: number } | null>(null);
  const start = useRef(Date.now());
  const deb = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Depende só do valor de `slot`: reabrir o bloco inicial só quando o período muda de fato.
  const slotParam = params.get('slot');
  useEffect(() => {
    const s = slotParam;
    const v = s === 'morning' || s === 'midday' || s === 'evening' ? s : slotFor(new Date().getHours());
    setSlot(v); setOpen(v === 'morning' ? 'sleep' : 'mood');
  }, [slotParam]);

  const checkIn = useLiveQuery(() => (slot ? getCheckIn(date, slot) : undefined), [slot, date]);
  if (!slot || !ready || !factors) return <div aria-busy="true" />;

  const all = blocks(settings.mode === 'complete', settings.usesMedication);
  const list = all.filter((b) => !b.opt || settings.optionalBlocks[b.opt]);
  const std = list.filter((b) => !b.opt), opt = list.filter((b) => b.opt);
  const ans = (checkIn?.answers ?? {}) as Record<string, Rec | undefined>;
  const blk = (b: BlockKey): Rec => ans[b] ?? {};
  const set = (b: BlockKey, k: string, v: unknown): void => { void saveBlock(date, slot, b, { [k]: v } as never); };
  const answered = (c: Cfg): boolean => Object.values(blk(c.id)).some(has);
  const done = list.filter(answered).length;
  const subs = [...factors.filter((f) => f.kind === 'substance' && f.active).map((f) => f.label), 'Nada'];
  const tags = factors.filter((f) => f.kind === 'tag' && f.active).map((f) => f.label);
  const summary = (c: Cfg): string => {
    const scs = c.items.filter((i): i is Extract<Item, { t: 'sc' }> => i.t === 'sc' && typeof blk(c.id)[i.k] === 'number');
    if (scs.length === 1 && c.items.filter((i) => i.t === 'sc').length === 1) { const v = blk(c.id)[scs[0]!.k] as number; return v === 3 ? 'Habitual' : `${REL[v - 1]} do habitual`; }
    if (scs.length) return scs.slice(0, 2).map((i) => `${(i.l ?? '').split(' ')[0]} ${REL[(blk(c.id)[i.k] as number) - 1]!.toLowerCase()}`).join(' · ');
    return answered(c) ? 'Registrado' : '';
  };

  const bedWake = (): { bed: number; wake: number } => sl ?? { bed: toHours(blk('sleep').bedtime as string | undefined, 23), wake: toHours(blk('sleep').wakeTime as string | undefined, 7) };
  const onDial = (v: { bed: number; wake: number }): void => {
    setSl(v); clearTimeout(deb.current);
    deb.current = setTimeout(() => void saveBlock(date, slot, 'sleep', { bedtime: fmtH(v.bed), wakeTime: fmtH(v.wake) }), 350);
  };

  const render = (c: Cfg, it: Item, idx: number): ReactNode => {
    const b = blk(c.id);
    if ('when' in it && it.when && !it.when(b)) return null;
    if (it.t === 'sc') {
      const v = b[it.k] as Rel5 | undefined;
      return (
        <div key={it.k}>
          <div className="sc2"><div className="sl">{it.l ?? ''}<span className="rv">{v ? REL[v - 1] : ''}</span></div>
            <div className="track" role="radiogroup" aria-label={it.l ?? c.title}>
              {([1, 2, 3, 4, 5] as const).map((n) => <button key={n} role="radio" aria-checked={v === n} aria-label={REL[n - 1]} className={`dot ${v === n ? 'sel' : ''}`} onClick={() => set(c.id, it.k, v === n ? undefined : n)} />)}
            </div>
            <div className="sends"><span>{it.lo ?? REL[0]}</span><span>{it.mid ?? COPY.scale.usual}</span><span>{it.hi ?? REL[4]}</span></div>
          </div>
          {it.note && <p className="note" style={{ marginTop: 4 }}>{it.note}</p>}
          {idx === 0 && <p className="note hint">{COPY.checkIn.hint}</p>}
        </div>
      );
    }
    if (it.t === 'var') return <div key="var" style={{ margin: '8px 0 2px' }}><button className={`chip sm ${b.varied ? 'sel' : ''}`} aria-pressed={!!b.varied} onClick={() => set(c.id, 'varied', b.varied ? undefined : true)}>{COPY.checkIn.varied}</button></div>;
    if (it.t === 'seg') return (
      <div className="sc2" key={it.k}><div className="sl">{it.l}</div>
        <div className="pseg" style={{ display: 'grid', gap: 6, gridTemplateColumns: `repeat(${it.opts.length},1fr)` }}>
          {it.opts.map(([lab, val]) => <button key={lab} className={b[it.k] === val ? 'sel' : ''} aria-pressed={b[it.k] === val} onClick={() => set(c.id, it.k, b[it.k] === val ? undefined : val)}>{lab}</button>)}
        </div></div>
    );
    if (it.t === 'chips') {
      const sel = (b[it.k] as string[] | undefined) ?? [];
      const lst = it.list ?? (it.src === 'subs' ? subs : tags);
      const tog = (v: string): void => set(c.id, it.k, sel.includes(v) ? sel.filter((x) => x !== v) : v === 'Nada' ? ['Nada'] : [...sel.filter((x) => x !== 'Nada'), v]);
      return <div className="sc2" key={it.k}><div className="sl">{it.l}</div><div className="chips">{lst.map((o) => <button key={o} className={`chip sm ${sel.includes(o) ? 'sel' : ''}`} aria-pressed={sel.includes(o)} onClick={() => tog(o)}>{it.src === 'tags' ? tagLabel(o) : o}</button>)}</div></div>;
    }
    if (it.t === 'multi') {
      const sel = (b[it.k] as string[] | undefined) ?? [];
      // Desmarcar a última grava `undefined`: "nenhuma" e "nunca respondeu" ficam iguais, sem lista vazia solta.
      const tog = (id: string): void => { const next = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]; set(c.id, it.k, next.length ? next : undefined); };
      return (
        <div className="sc2" key={it.k}><div className="sl">{it.l}</div>
          {it.hint && <p className="note" style={{ margin: '0 0 8px' }}>{it.hint}</p>}
          <div className="chips" role="group" aria-label={it.l}>{it.opts.map(([id, lab]) => <button key={id} className={`chip sm ${sel.includes(id) ? 'sel' : ''}`} aria-pressed={sel.includes(id)} onClick={() => tog(id)}>{lab}</button>)}</div>
        </div>
      );
    }
    if (it.t === 'step') {
      const v = b[it.k] as number | undefined, n = v ?? it.def;
      return <div className="sc2" key={it.k}><div className="sl">{it.l}</div><div className="mstep">
        <button aria-label="Menos" onClick={() => set(c.id, it.k, clamp(n - 1, 0, 12))}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 12h14" /></svg></button>
        <span className="v" style={{ color: v === undefined ? 'var(--mute)' : undefined }}>{n}</span><button aria-label="Mais" onClick={() => set(c.id, it.k, clamp(n + 1, 0, 12))}><Icon n="plus" s={22} /></button></div></div>;
    }
    if (it.t === 'time') {
      const v = b[it.k] as string | undefined, cur = (v ? v.split(':').map(Number) : it.def) as [number, number], put = (h: number, m: number): void => set(c.id, it.k, `${pad((h + 24) % 24)}:${pad((m + 60) % 60)}`);
      const btn = (lab: string, fn: () => void, txt: string): ReactNode => <button aria-label={lab} onClick={fn} style={{ width: 40, height: 40 }}>{txt}</button>;
      return <div className="sc2" key={it.k}><div className="sl">{it.l}</div><div className="mstep" style={{ gap: 8 }}>
        {btn('Menos uma hora', () => put(cur[0] - 1, cur[1]), '−')}<span className="v" style={{ color: v ? undefined : 'var(--mute)' }}>{pad(cur[0])}</span>{btn('Mais uma hora', () => put(cur[0] + 1, cur[1]), '+')}
        <span className="u">:</span>{btn('Menos 15 minutos', () => put(cur[0], cur[1] - 15), '−')}<span className="v" style={{ color: v ? undefined : 'var(--mute)' }}>{pad(cur[1])}</span>{btn('Mais 15 minutos', () => put(cur[0], cur[1] + 15), '+')}</div></div>;
    }
    if (it.t === 'sleep') {
      const { bed, wake } = bedWake(), dur = (wake + 24 - bed) % 24, touched = has(blk('sleep').bedtime);
      return (
        <div className="sc2" key="sleep"><div className="sl">Quando você dormiu<span className="rv">{touched || sl ? fmtDur(dur) : 'arraste a lua e o sol'}</span></div>
          <Dial size={220} bed={bed} wake={wake} interactive onChange={onDial} label="Seletor de sono" />
          <div className="row between" style={{ marginTop: 4 }}><div><div className="eyebrow">Dormiu</div><b style={{ font: '500 1.4rem var(--serif)' }}>{fmtH(bed)}</b></div><div style={{ textAlign: 'right' }}><div className="eyebrow">Acordou</div><b style={{ font: '500 1.4rem var(--serif)' }}>{fmtH(wake)}</b></div></div></div>
      );
    }
    const n = eps?.length ?? 0;
    // Num dia passado, o botão registraria o episódio agora: fica só o resumo daquele dia.
    const quando = past ? 'neste dia' : 'hoje';
    return <div className="sc2" key="imp">{!past && <button className="btn sm" onClick={() => openEpisode()}><Icon n="plus" s={16} /> Registrar episódio</button>}<p className="note" style={{ marginTop: past ? 0 : 8 }}>{n ? `${n} ${n === 1 ? 'episódio registrado' : 'episódios registrados'} ${quando}.` : `Nenhum episódio registrado ${quando}.`} Para escrever mais, use o Caderno.</p></div>;
  };

  const card = (c: Cfg): ReactNode => {
    const isOpen = open === c.id, sum = summary(c), b = blk(c.id);
    const sels = c.sel.filter((s) => !s.legacy || has(b[s.k]));
    return (
      <section key={c.id} className={`bk ${isOpen ? 'open' : ''}`}>
        <button className="bkh" aria-expanded={isOpen} aria-controls={`${c.id}-b`} onClick={() => setOpen(isOpen ? null : c.id)}>
          <span className="bkn">{pad(c.n)}</span>
          <span className="grow"><span className="bkt">{c.title}</span><span className="bkd">{c.description}</span></span>
          <span className="bkr">{sum && <span className="badge">{sum}</span>}<span className="obtn">{isOpen ? COPY.checkIn.close : COPY.checkIn.open} <Icon n="down" s={14} /></span></span>
        </button>
        {isOpen && (
          <div className="bkb" id={`${c.id}-b`}>
            {c.items.map((it, i) => render(c, it, i))}
            {sels.length > 0 && (
              <div className="bkdet"><div className="dh">{COPY.checkIn.details}</div>
                <div className="dgrid">{sels.map((s) => (
                  <label className="sel" key={s.k}><span>{s.l}</span>
                    <select aria-label={s.l} value={(b[s.k] as string | undefined) ?? ''} onChange={(e) => set(c.id, s.k, e.target.value || undefined)}>
                      <option value="">{COPY.checkIn.noDetail}</option>{optsWith(s, b[s.k]).map((o) => <option key={o} value={o}>{o}</option>)}
                    </select></label>))}</div></div>
            )}
          </div>
        )}
      </section>
    );
  };

  const save = async (): Promise<void> => {
    const c = checkIn ?? (await saveBlock(date, slot, 'mood', {}));
    // Editar um check-in já concluído não troca o tempo que ele levou para ser feito.
    const took = c.status === 'complete' && c.durationSec !== undefined ? c.durationSec : Math.round((Date.now() - start.current) / 1000);
    await completeCheckIn(c.id, took);
    toast(COPY.checkIn.saved);
    router.push(back);
  };
  const remove = async (): Promise<void> => {
    if (!checkIn) return;
    const snapshot = checkIn;
    await removeCheckIn(snapshot.id);
    router.push(back);
    toast(COPY.checkIn.deleted, { label: COPY.checkIn.undo, run: () => { void db().checkIns.put(snapshot); } });
  };
  const dayLabel = parseLocal(date).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });

  return (
    <>
      <div className="hdr"><div className="row"><button className="ib" aria-label="Voltar" onClick={() => router.push(back)} style={{ marginLeft: -10 }}><Icon n="left" s={24} /></button><div className="eyebrow">{{ morning: COPY.home.checkInMorning, midday: COPY.home.checkInMidday, evening: COPY.home.checkInEvening }[slot]}{past ? ` · ${dayLabel}` : ''}</div></div>
        {checkIn && <button className="ib" aria-label={COPY.checkIn.remove} onClick={() => void remove()} style={{ marginRight: -10 }}><Icon n="trash" s={21} /></button>}</div>
      <h1 className="title-lg">{COPY.checkIn.title}</h1>
      <p className="sub" style={{ margin: '6px 0 16px' }}>{COPY.checkIn.subtitle}</p>
      <div className="bks">{std.map(card)}</div>
      <div className="eyebrow" style={{ marginTop: 32 }}>Opcionais</div>
      <h2 className="title" style={{ margin: '6px 0 4px', fontSize: '1.6rem' }}>{COPY.checkIn.optionalTitle}</h2>
      <p className="sub" style={{ marginBottom: 14 }}>{COPY.checkIn.optionalSubtitle} <Link className="link" href="/ajustes/blocos">Gerenciar blocos</Link></p>
      {opt.length ? <div className="bks">{opt.map(card)}</div> : <div className="card flat"><p className="sub">Nenhum bloco opcional ativado.</p></div>}
      <div className="pfoot">
        <div className="pbar" role="progressbar" aria-label="Blocos com registro" aria-valuemin={0} aria-valuemax={list.length} aria-valuenow={done}><i style={{ width: `${(done / list.length) * 100}%` }} /></div>
        <div className="row between"><span className="muted" aria-live="polite">{COPY.checkIn.progress(done, list.length)}</span><button className="btn primary sm" onClick={() => void save()}>{COPY.checkIn.save}</button></div>
      </div>
    </>
  );
}

export default function CheckInPage(): ReactNode {
  return <Suspense fallback={<div aria-busy="true" />}><CheckInInner /></Suspense>;
}
