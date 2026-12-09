'use client';

import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { COPY } from '@/lib/copy/pt-BR';
import { todayLocal } from '@/lib/dates';
import { completeCheckIn, getCheckIn, getSettings, saveBlock } from '@/lib/db';
import type { BlockKey, Rel5, Slot } from '@/types';

interface ScaleCfg { key: string; label?: string; lo?: string; hi?: string; onlyComplete?: boolean }
interface SelectCfg { key: string; label: string; options: string[] }
interface BlockCfg {
  id: BlockKey; copy: { n: number; title: string; description: string };
  scales: ScaleCfg[]; selects: SelectCfg[]; varied?: boolean; times?: boolean;
}

const BLOCKS: BlockCfg[] = [
  { id: 'mood', copy: COPY.blocks.mood, scales: [{ key: 'value' }], varied: true, selects: [
    { key: 'extra', label: 'Além do humor predominante, o que mais esteve presente?', options: ['Alegria', 'Euforia', 'Irritabilidade', 'Tristeza', 'Ansiedade', 'Vazio', 'Calma'] },
    { key: 'course', label: 'Como o humor se comportou ao longo do dia?', options: ['Estável', 'Oscilou várias vezes', 'Piorou ao longo do dia', 'Melhorou ao longo do dia'] },
  ] },
  { id: 'energy', copy: COPY.blocks.energy, scales: [{ key: 'energy', label: 'Energia' }, { key: 'agitation', label: 'Agitação interna' }, { key: 'anxiety', label: 'Ansiedade', onlyComplete: true }], varied: true, selects: [
    { key: 'combo', label: 'Como energia e agitação se combinaram?', options: ['Muita energia sem inquietação', 'Inquietação mesmo cansado', 'As duas altas', 'As duas baixas'] },
    { key: 'course', label: 'Como a energia se comportou ao longo do dia?', options: ['Estável', 'Oscilou', 'Caiu à tarde', 'Aumentou à noite'] },
  ] },
  { id: 'sleep', copy: COPY.blocks.sleep, times: true, scales: [{ key: 'rest', label: 'Descanso ao acordar', lo: 'Exausto', hi: 'Muito descansado' }], selects: [
    { key: 'quality', label: 'Como foi dormir?', options: ['Dormi bem', 'Dormi pouco sem sentir necessidade de mais', 'Tive dificuldade para pegar no sono', 'Acordei várias vezes', 'Acordei muito cedo'] },
  ] },
  { id: 'cognition', copy: COPY.blocks.cognition, scales: [
    { key: 'speed', label: 'Velocidade dos pensamentos', lo: 'Bem mais lentos', hi: 'Bem mais rápidos' },
    { key: 'rumination', label: 'Mente presa em preocupações', lo: 'Bem menos', hi: 'Bem mais' },
    { key: 'focus', label: 'Dificuldade de concentração', lo: 'Bem menos', hi: 'Bem mais' },
  ], selects: [{ key: 'main', label: 'O que mais ocorreu?', options: ['Pensamentos acelerados', 'Ruminação', 'Preocupação', 'Dificuldade de concentração', 'Mente vazia'] }] },
  { id: 'behavior', copy: COPY.blocks.behavior, scales: [
    { key: 'initiation', label: 'Começar as tarefas', lo: 'Bem mais difícil', hi: 'Bem mais fácil' },
    { key: 'sociability', label: 'Fala e socialização', lo: 'Bem menos', hi: 'Bem mais' },
    { key: 'initiative', label: 'Projetos e iniciativas', lo: 'Bem menos', hi: 'Bem mais' },
  ], selects: [] },
];

type Block = Record<string, unknown>;
const slotFor = (h: number): Slot => (h < 12 ? 'morning' : h >= 18 ? 'evening' : 'midday');

function CheckInInner(): ReactNode {
  const router = useRouter();
  const params = useSearchParams();
  const today = todayLocal();
  const [slot, setSlot] = useState<Slot | null>(null);
  const [open, setOpen] = useState<BlockKey | null>(null);
  const start = useRef(Date.now());
  useEffect(() => {
    const s = params.get('slot');
    const sl = s === 'morning' || s === 'midday' || s === 'evening' ? s : slotFor(new Date().getHours());
    setSlot(sl);
    setOpen(sl === 'morning' ? 'sleep' : 'mood');
  }, [params]);

  const settings = useLiveQuery(() => getSettings(), []);
  const checkIn = useLiveQuery(() => (slot ? getCheckIn(today, slot) : undefined), [slot, today]);
  if (!slot || !settings) return <main className="wrap" aria-busy="true" />;

  const answers = (checkIn?.answers ?? {}) as Record<string, Block | undefined>;
  const val = (b: BlockKey, k: string): unknown => answers[b]?.[k];
  const set = (b: BlockKey, k: string, v: unknown): void => {
    void saveBlock(today, slot, b, { [k]: v } as never);
  };
  const hasRecord = (cfg: BlockCfg): boolean => Object.values(answers[cfg.id] ?? {}).some((v) => v !== undefined);
  const done = BLOCKS.filter(hasRecord).length;
  const summary = (cfg: BlockCfg): string => {
    const first = cfg.scales.find((s) => typeof val(cfg.id, s.key) === 'number');
    if (!first) return hasRecord(cfg) ? 'Registrado' : '';
    const v = val(cfg.id, first.key) as Rel5;
    return v === 3 ? COPY.scale.usual : `${COPY.scale.labels[v - 1]} ${COPY.scale.aboveUsual}`;
  };

  const save = async (): Promise<void> => {
    const c = checkIn ?? (await saveBlock(today, slot, 'impulsivity', {}));
    await completeCheckIn(c.id, Math.round((Date.now() - start.current) / 1000));
    router.push('/hoje');
  };

  return (
    <main className="wrap">
      <button className="muted" onClick={() => router.push('/hoje')} aria-label="Voltar para Hoje" style={{ minHeight: 44 }}>← Hoje</button>
      <h1 className="title-lg" style={{ margin: '8px 0 6px' }}>{COPY.checkIn.title}</h1>
      <p className="sub" style={{ marginBottom: 16 }}>{COPY.checkIn.subtitle}</p>

      <div className="bks">
        {BLOCKS.map((cfg) => {
          const isOpen = open === cfg.id;
          const sum = summary(cfg);
          return (
            <section key={cfg.id} className={`bk ${isOpen ? 'open' : ''}`}>
              <button className="bkh" aria-expanded={isOpen} aria-controls={`${cfg.id}-body`} onClick={() => setOpen(isOpen ? null : cfg.id)}>
                <span className="bkn">{String(cfg.copy.n).padStart(2, '0')}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="bkt">{cfg.copy.title}</span>
                  <span className="bkd">{cfg.copy.description}</span>
                </span>
                <span className="bkr">
                  {sum && <span className="badge">{sum}</span>}
                  <span className="obtn">{isOpen ? COPY.checkIn.close : COPY.checkIn.open}</span>
                </span>
              </button>

              {isOpen && (
                <div className="bkb" id={`${cfg.id}-body`}>
                  {cfg.times && (
                    <div className="sc2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      {(['bedtime', 'wakeTime'] as const).map((k) => (
                        <label key={k} style={{ display: 'grid', gap: 6, fontSize: '.82rem', color: 'var(--mute)' }}>
                          {k === 'bedtime' ? 'Dormiu às' : 'Acordou às'}
                          <input className="timefield" type="time" value={(val('sleep', k) as string | undefined) ?? ''} onChange={(e) => set('sleep', k, e.target.value || undefined)} />
                        </label>
                      ))}
                    </div>
                  )}
                  {cfg.scales.filter((s) => !s.onlyComplete || settings.mode === 'complete').map((s, i) => {
                    const v = val(cfg.id, s.key) as Rel5 | undefined;
                    return (
                      <div className="sc2" key={s.key}>
                        <div className="sl">{s.label ?? ''}<span className="rv">{v ? COPY.scale.labels[v - 1] : ''}</span></div>
                        <div className="track" role="radiogroup" aria-label={s.label ?? cfg.copy.title}>
                          {([1, 2, 3, 4, 5] as const).map((n) => (
                            <button key={n} role="radio" aria-checked={v === n} aria-label={COPY.scale.labels[n - 1]} className={`dot ${v === n ? 'sel' : ''}`} onClick={() => set(cfg.id, s.key, v === n ? undefined : n)} />
                          ))}
                        </div>
                        <div className="sends"><span>{s.lo ?? COPY.scale.labels[0]}</span><span>{COPY.scale.usual}</span><span>{s.hi ?? COPY.scale.labels[4]}</span></div>
                        {i === 0 && <p className="muted" style={{ marginTop: 6 }}>{COPY.checkIn.hint}</p>}
                      </div>
                    );
                  })}
                  {cfg.varied && (
                    <div style={{ margin: '12px 0 2px' }}>
                      <button className={`chip ${val(cfg.id, 'varied') ? 'sel' : ''}`} aria-pressed={!!val(cfg.id, 'varied')} onClick={() => set(cfg.id, 'varied', val(cfg.id, 'varied') ? undefined : true)}>
                        {COPY.checkIn.varied}
                      </button>
                    </div>
                  )}
                  {cfg.selects.length > 0 && (
                    <div className="dgrid">
                      <p style={{ color: 'var(--accent)', fontWeight: 600, fontSize: '.88rem' }}>{COPY.checkIn.details}</p>
                      {cfg.selects.map((s) => (
                        <label key={s.key}>{s.label}
                          <select value={(val(cfg.id, s.key) as string | undefined) ?? ''} onChange={(e) => set(cfg.id, s.key, e.target.value || undefined)}>
                            <option value="">{COPY.checkIn.noDetail}</option>
                            {s.options.map((o) => <option key={o}>{o}</option>)}
                          </select>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <div className="pfoot">
        <div className="pbar" role="progressbar" aria-valuemin={0} aria-valuemax={BLOCKS.length} aria-valuenow={done}><i style={{ width: `${(done / BLOCKS.length) * 100}%` }} /></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span className="muted" aria-live="polite">{COPY.checkIn.progress(done, BLOCKS.length)}</span>
          <button className="btn primary" onClick={() => void save()}>{COPY.checkIn.save}</button>
        </div>
      </div>
    </main>
  );
}

export default function CheckInPage(): ReactNode {
  return <Suspense fallback={<main className="wrap" aria-busy="true" />}><CheckInInner /></Suspense>;
}
