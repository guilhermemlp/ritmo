'use client';
/** Registro de episódio em 1 toque, detalhes opcionais e ferramentas do momento (respirar, deixar passar, lista, apoio). */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bars, Icon, Seg, pad } from '@/components/ui';
import { useUi } from '@/components/AppShell';
import { earlierToday } from '@/lib/dates';
import { addEpisode, db, removeEpisode, updateEpisode } from '@/lib/db';
import { useFactors, useSettings } from '@/lib/hooks';
import type { Episode, Scale5 } from '@/types';

const BEFORE = ['Cansado', 'Acelerado', 'Irritado', 'Entediado', 'Sozinho', 'Em conflito', 'Ansioso', 'Estímulo à mão', 'Sensação de urgência'];
const SOUGHT = ['Validação', 'Alívio de tensão', 'Fuga do tédio', 'Conexão', 'Excitação', 'Regular humor ou energia'];
const OUTCOMES: [string, NonNullable<Episode['outcome']>][] = [['Concluí como queria', 'completed'], ['Interrompi', 'interrupted'], ['Não consegui concluir', 'not_completed']];
const AFTER = ['Alívio', 'Vazio', 'Indiferente', 'Outro'];
const URG = ['Leve', 'Moderada', 'Forte', 'Muito forte', 'Intensa'];
const BREATH_SEC = 60;

type Step = 'urg' | 'detail' | 'saved' | 'menu' | 'breath' | 'timer' | 'list' | 'support';

function Head({ title, sub, onClose }: { title: string; sub?: string; onClose: () => void }): ReactNode {
  return (
    <>
      <div className="grab" />
      <div className="row between" style={{ marginBottom: 6 }}>
        <div><div className="eyebrow">{sub ?? 'Episódio'}</div><h2 className="title">{title}</h2></div>
        <button className="ib" onClick={onClose} aria-label="Fechar" style={{ marginRight: -8 }}><Icon n="x" s={22} /></button>
      </div>
    </>
  );
}

/** Sem `episode`: registro novo. Com `episode` (vindo do Histórico): edita ou exclui esse registro. */
export function EpisodeSheet({ onClose, episode }: { onClose: () => void; episode?: Episode }): ReactNode {
  const router = useRouter();
  const { toast } = useUi();
  const { settings } = useSettings();
  const factors = useFactors();
  const [step, setStep] = useState<Step>(episode ? 'detail' : 'urg');
  const [urg, setUrg] = useState<Scale5>(episode?.urgency ?? 3);
  const [when, setWhen] = useState(0);
  const [before, setBefore] = useState<string[]>(episode?.before ?? []);
  const [sought, setSought] = useState<string | undefined>(episode?.sought);
  const [outcome, setOutcome] = useState<Episode['outcome']>(episode?.outcome);
  const [after, setAfter] = useState<string | undefined>(episode?.after);
  const [saved, setSaved] = useState<Episode | null>(null);

  const triggers = (factors ?? []).filter((f) => f.kind === 'trigger' && f.active).map((f) => f.label);

  const save = async (): Promise<void> => {
    const at = when === 2 ? earlierToday() : new Date();
    if (when === 1) at.setHours(at.getHours() - 1);
    const ep = await addEpisode({ occurredAt: at.toISOString(), urgency: urg, before, sought, outcome, after });
    setSaved(ep); setStep('saved');
  };
  const saveEdit = async (): Promise<void> => {
    if (!episode) return;
    await updateEpisode(episode.id, { urgency: urg, before, sought, outcome, after });
    onClose(); toast('Episódio atualizado.');
  };
  const removeEdit = async (): Promise<void> => {
    if (!episode) return;
    const snapshot = (await db().episodes.get(episode.id)) ?? episode;
    await removeEpisode(episode.id);
    onClose(); toast('Episódio excluído.', { label: 'Desfazer', run: () => { void db().episodes.put(snapshot); } });
  };
  const toggle = (arr: string[], v: string): string[] => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const back = <button className="btn ghost" onClick={() => setStep(saved ? 'saved' : 'menu')}>Voltar</button>;

  /* ferramentas */
  const [left, setLeft] = useState(600);
  const [running, setRunning] = useState(false);
  const iv = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  useEffect(() => () => clearInterval(iv.current), []);
  useEffect(() => { if (!running) return; iv.current = setInterval(() => setLeft((l) => (l <= 1 ? (setRunning(false), 0) : l - 1)), 1000); return () => clearInterval(iv.current); }, [running]);
  // Deixar passar: sair da tela do contador interrompe a contagem (não segue correndo escondida).
  useEffect(() => { if (step !== 'timer') setRunning(false); }, [step]);

  /* Respirar: 1 minuto de verdade. Começa ao abrir, termina sozinho em 0 e para ao sair da tela. */
  const [bLeft, setBLeft] = useState(BREATH_SEC);
  const [bRun, setBRun] = useState(false);
  useEffect(() => { if (step === 'breath') { setBLeft(BREATH_SEC); setBRun(true); } else setBRun(false); }, [step]);
  useEffect(() => {
    if (!bRun) return;
    const end = Date.now() + bLeft * 1000; // pelo relógio: não atrasa se a aba ficar lenta
    const t = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setBLeft(left);
      if (left === 0) setBRun(false);
    }, 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bRun]);
  const bDone = bLeft === 0;
  const breath = bDone ? 'Pronto' : Math.floor((BREATH_SEC - bLeft) / 5) % 2 ? 'Solte' : 'Inspire';

  const urgency = (
    <>
      <div className="sect">Quão forte foi a urgência?</div>
      <div className="lv" role="radiogroup" aria-label="Intensidade da urgência">
        {([1, 2, 3, 4, 5] as const).map((v) => (
          <button key={v} role="radio" aria-checked={urg === v} className={urg === v ? 'sel' : ''} aria-label={URG[v - 1]} onClick={() => setUrg(v)}><Bars v={v} /><span>{v}</span></button>
        ))}
      </div>
      <div className="pick" style={{ marginTop: 8 }}>{URG[urg - 1]}</div>
    </>
  );

  if (step === 'urg') return (
    <>
      <Head title="Registrar agora" onClose={onClose} />
      <p className="sub">Leva poucos segundos. Os detalhes são opcionais e você pode completar depois.</p>
      {urgency}
      <div className="sect">Quando</div>
      <Seg label="Quando" value={when} onChange={setWhen} options={[[0, 'Agora'], [1, 'Há 1 hora'], [2, 'Mais cedo hoje']] as const} />
      <div style={{ height: 18 }} />
      <button className="btn warm" onClick={() => void save()}>Salvar</button>
      <button className="btn" onClick={() => setStep('detail')}>Adicionar detalhes</button>
      <button className="btn ghost" onClick={() => setStep('menu')}><Icon n="wind" s={18} /> Só quero respirar um pouco</button>
    </>
  );

  if (step === 'detail') {
    const chips = (list: string[], sel: (v: string) => boolean, on: (v: string) => void): ReactNode => (
      <div className="chips">{list.map((o) => <button key={o} className={`chip sm ${sel(o) ? 'sel' : ''}`} aria-pressed={sel(o)} onClick={() => on(o)}>{o}</button>)}</div>
    );
    const at = episode ? new Date(episode.occurredAt) : null;
    return (
      <>
        {at
          ? <><Head title="Editar episódio" sub={`${at.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })} · ${pad(at.getHours())}:${pad(at.getMinutes())}`} onClose={onClose} />{urgency}</>
          : <><Head title="Detalhes" onClose={onClose} /><p className="sub">Tudo opcional. Escolha só o que fizer sentido agora.</p></>}
        <div className="sect">Como eu estava antes</div>{chips([...new Set([...BEFORE, ...triggers, ...before])], (v) => before.includes(v), (v) => setBefore(toggle(before, v)))}
        <div className="sect">O que eu buscava</div>{chips([...new Set([...SOUGHT, ...(sought ? [sought] : [])])], (v) => sought === v, (v) => setSought(sought === v ? undefined : v))}
        <div className="sect">Como terminou</div>{chips(OUTCOMES.map((o) => o[0]), (v) => OUTCOMES.find((o) => o[0] === v)?.[1] === outcome, (v) => { const o = OUTCOMES.find((x) => x[0] === v)![1]; setOutcome(outcome === o ? undefined : o); })}
        <div className="sect">Depois</div>{chips([...new Set([...AFTER, ...(after ? [after] : [])])], (v) => after === v, (v) => setAfter(after === v ? undefined : v))}
        <div style={{ height: 16 }} />
        {episode ? (
          <>
            <button className="btn warm" onClick={() => void saveEdit()}>Salvar alterações</button>
            <button className="btn ghost" onClick={() => void removeEdit()}><Icon n="trash" s={18} /> Excluir episódio</button>
          </>
        ) : <button className="btn warm" onClick={() => void save()}>Salvar episódio</button>}
        <p className="note" style={{ textAlign: 'center', marginTop: 10 }}>Para escrever mais, use o Caderno.</p>
      </>
    );
  }

  if (step === 'saved') return (
    <>
      <Head title="Episódio salvo" sub="Registrado" onClose={onClose} />
      <div className="card tint" style={{ marginBottom: 14 }}>
        <div className="row"><span className="li" style={{ width: 'auto', padding: 0, minHeight: 0 }}><span className="bub"><Icon n="check" s={20} /></span></span><div><b>Tudo certo.</b><div className="sub">Registrar já é um passo. Sem julgamento.</div></div></div>
      </div>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Se quiser, um momento para você</div>
      <div className="list">
        <button className="li" onClick={() => setStep('breath')}><span className="bub"><Icon n="wind" s={20} /></span><span className="grow"><b>Respirar por 1 minuto</b><small>Guiado, no seu ritmo</small></span><Icon n="right" s={18} /></button>
        <button className="li" onClick={() => { setLeft(600); setRunning(false); setStep('timer'); }}><span className="bub n"><Icon n="timer" s={20} /></span><span className="grow"><b>Deixar o impulso passar</b><small>10 minutos, com contagem</small></span><Icon n="right" s={18} /></button>
        <button className="li" onClick={() => setStep('list')}><span className="bub y"><Icon n="list" s={20} /></span><span className="grow"><b>Minha lista do que ajuda</b><small>{settings.coping.length} itens seus</small></span><Icon n="right" s={18} /></button>
        <button className="li" onClick={() => setStep('support')}><span className="bub s"><Icon n="heart" s={20} /></span><span className="grow"><b>Contato de apoio</b><small>{settings.support?.name ?? 'Não definido'}</small></span><Icon n="right" s={18} /></button>
        <button className="li" onClick={() => { onClose(); router.push('/caderno?nova=1'); }}><span className="bub"><Icon n="book" s={20} /></span><span className="grow"><b>Escrever sobre isso</b><small>No seu caderno, sem pressa</small></span><Icon n="right" s={18} /></button>
      </div>
      <div style={{ height: 14 }} />
      <button className="btn ghost" onClick={async () => { if (saved) await removeEpisode(saved.id); onClose(); toast('Episódio desfeito.'); }}>Desfazer</button>
      <button className="btn" onClick={onClose}>Concluir</button>
    </>
  );

  if (step === 'menu') return (
    <>
      <Head title="Um momento" sub="Para você" onClose={onClose} />
      <div className="list">
        <button className="li" onClick={() => setStep('breath')}><span className="bub"><Icon n="wind" s={20} /></span><span className="grow"><b>Respirar por 1 minuto</b></span><Icon n="right" s={18} /></button>
        <button className="li" onClick={() => { setLeft(600); setRunning(false); setStep('timer'); }}><span className="bub n"><Icon n="timer" s={20} /></span><span className="grow"><b>Deixar o impulso passar</b></span><Icon n="right" s={18} /></button>
        <button className="li" onClick={() => setStep('list')}><span className="bub y"><Icon n="list" s={20} /></span><span className="grow"><b>Minha lista do que ajuda</b></span><Icon n="right" s={18} /></button>
        <button className="li" onClick={() => setStep('support')}><span className="bub s"><Icon n="heart" s={20} /></span><span className="grow"><b>Contato de apoio</b></span><Icon n="right" s={18} /></button>
      </div>
      <div style={{ height: 12 }} />
      <button className="btn ghost" onClick={() => setStep('urg')}>Voltar</button>
    </>
  );

  if (step === 'breath') return (
    <>
      <Head title="Respirar" sub="1 minuto" onClose={onClose} />
      <div className={`breath ${bRun ? '' : 'still'}`} aria-hidden="true"><i /><span>{breath}</span></div>
      <div className="t" role="timer" aria-live="off" aria-label={`Faltam ${bLeft} segundos`} style={{ textAlign: 'center', font: '500 1.6rem var(--serif)' }}>{pad(Math.floor(bLeft / 60))}:{pad(bLeft % 60)}</div>
      <p className="sub" role="status" style={{ textAlign: 'center' }}>{bDone ? 'Um minuto concluído. Fique o tempo que precisar.' : bRun ? 'Inspire pelo nariz e solte devagar.' : 'Pausado.'}</p>
      <div style={{ height: 8 }} />
      {bDone
        ? <button className="btn primary" onClick={() => { setBLeft(BREATH_SEC); setBRun(true); }}>Recomeçar</button>
        : <button className="btn primary" onClick={() => setBRun((r) => !r)}>{bRun ? 'Pausar' : 'Continuar'}</button>}
      {back}
    </>
  );

  if (step === 'timer') return (
    <>
      <Head title="Deixar passar" sub="10 minutos" onClose={onClose} />
      <div className="tring">
        <svg width="200" height="200" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="88" fill="none" stroke="var(--line)" strokeWidth="10" />
          <circle cx="100" cy="100" r="88" fill="none" stroke="var(--accent)" strokeWidth="10" strokeLinecap="round" strokeDasharray="553" strokeDashoffset={553 * (1 - left / 600)} transform="rotate(-90 100 100)" style={{ transition: 'stroke-dashoffset 1s linear' }} />
        </svg>
        <div className="t">{pad(Math.floor(left / 60))}:{pad(left % 60)}</div>
      </div>
      <p className="sub" style={{ textAlign: 'center' }}>Impulsos costumam subir, chegar ao pico e descer. Você só precisa observar.</p>
      <button className="btn primary" onClick={() => setRunning((r) => !r)}>{left === 0 ? 'Concluído' : running ? 'Pausar' : left < 600 ? 'Continuar' : 'Começar'}</button>
      {back}
    </>
  );

  if (step === 'list') return (
    <>
      <Head title="Minha lista" sub="O que costuma ajudar" onClose={onClose} />
      {settings.coping.length ? (
        <div className="list">{settings.coping.map((c) => <div className="li" key={c}><span className="bub y"><Icon n="check" s={18} /></span><span className="grow">{c}</span></div>)}</div>
      ) : <div className="card flat"><p className="sub">Você ainda não escreveu a sua lista. Em Ajustes → Minha lista do que ajuda.</p></div>}
      <p className="note" style={{ marginTop: 10 }}>Escrita por você. O Ritmo não sugere condutas.</p>
      {back}
    </>
  );

  return (
    <>
      <Head title="Contato de apoio" sub="Pessoa de confiança" onClose={onClose} />
      {settings.support ? (
        <>
          <div className="card"><div className="row"><span className="li" style={{ width: 'auto', padding: 0, minHeight: 0 }}><span className="bub s"><Icon n="heart" s={20} /></span></span><div><b>{settings.support.name}</b><div className="sub">{settings.support.phone}</div></div></div></div>
          <div style={{ height: 12 }} />
          <a className="btn warm" href={`tel:${settings.support.phone.replace(/\s/g, '')}`} style={{ textDecoration: 'none' }}><Icon n="phone" s={18} /> Ligar</a>
        </>
      ) : <div className="card flat"><p className="sub">Defina alguém de confiança em Ajustes → Contato de apoio.</p></div>}
      <div className="banner" style={{ marginTop: 14 }}><Icon n="info" s={20} /><span>Em sofrimento intenso, o CVV atende 24 h pelo <b>188</b>, gratuito.</span></div>
      {back}
    </>
  );
}
