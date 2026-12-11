'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useUi } from '@/components/AppShell';
import { Face, Icon, ViewSwitch } from '@/components/ui';
import { COPY, tagLabel } from '@/lib/copy/pt-BR';
import { parseLocal, todayLocal } from '@/lib/dates';
import { db, removeNote, upsertNote } from '@/lib/db';
import { useFactors, useNotes } from '@/lib/hooks';
import type { Note, Rel5 } from '@/types';

const PROMPTS = ['Como foi hoje, em poucas palavras?', 'Uma coisa que correu bem', 'O que notei no meu corpo e na minha energia', 'O que preciso soltar agora', 'Uma carta curta para mim mesmo'];
const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const words = (t: string): number => (t.trim() ? t.trim().split(/\s+/).length : 0);
const dShort = (iso: string): string => new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '');
const useWide = (): boolean => {
  const [w, setW] = useState(false);
  useEffect(() => { const m = matchMedia('(min-width:960px)'); const f = (): void => setW(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return w;
};

function Card({ n, active, onOpen }: { n: Note; active: boolean; onOpen: () => void }): ReactNode {
  return (
    <button className={`ncard ${active ? 'act' : ''}`} onClick={onOpen}>
      <div className="row between"><span className="eyebrow">{dShort(n.createdAt)}</span><span className="row" style={{ gap: 8, color: 'var(--mute)' }}>{n.pinned && <Icon n="pin" s={16} />}{n.mood && <Face v={n.mood} s={20} />}</span></div>
      <h3>{n.title || 'Sem título'}</h3><p className="clamp">{n.text}</p>
      {n.tags.length > 0 && <div className="tg">{n.tags.map((t) => <span key={t}>{tagLabel(t)}</span>)}</div>}
    </button>
  );
}

/** `day`: nota nova escrita para um dia do Histórico; `fromDay`: a seta volta para esse dia. */
function Editor({ note, tagsAll, onBack, onSaved, wide, day, fromDay }: { note: Note | null; tagsAll: string[]; onBack: () => void; onSaved: (n: Note) => void; wide: boolean; day?: string; fromDay?: boolean }): ReactNode {
  const { toast } = useUi();
  const router = useRouter();
  const [title, setTitle] = useState(note?.title ?? '');
  const [text, setText] = useState(note?.text ?? '');
  const [mood, setMood] = useState<Rel5 | undefined>(note?.mood);
  const [tags, setTags] = useState<string[]>(note?.tags ?? []);
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [status, setStatus] = useState(note ? 'Salvo' : 'Novo');
  const idRef = useRef<string | undefined>(note?.id);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const first = useRef(true);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (!note) area.current?.focus(); }, [note]);

  // Última versão ainda não gravada: ao sair da nota antes da pausa de 450 ms, grava na hora
  // em vez de perder o que acabou de ser digitado.
  const pending = useRef<((leaving?: boolean) => Promise<void>) | null>(null);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setStatus('Salvando…');
    clearTimeout(t.current);
    const write = async (leaving = false): Promise<void> => {
      pending.current = null;
      if (!idRef.current && !title.trim() && !text.trim()) { setStatus('Novo'); return; }
      const isNew = !idRef.current;
      const saved = await upsertNote({ id: idRef.current, title, text, mood, tags, pinned, date: day ?? todayLocal() });
      idRef.current = saved.id; setStatus('Salvo');
      if (isNew && !leaving) onSaved(saved); // saindo da nota: grava sem trazer a pessoa de volta
    };
    pending.current = write;
    t.current = setTimeout(() => void write(), 450);
    return () => clearTimeout(t.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, text, mood, tags, pinned]);
  useEffect(() => () => { void pending.current?.(true); }, []);

  const del = async (): Promise<void> => {
    clearTimeout(t.current); pending.current = null;
    const id = idRef.current; const snapshot = id ? await db().notes.get(id) : undefined;
    if (id) await removeNote(id);
    onBack();
    toast(COPY.notebook.deleted, snapshot ? { label: COPY.notebook.undo, run: () => { void db().notes.put(snapshot); router.replace(`/caderno?id=${snapshot.id}`); } } : undefined);
  };

  return (
    <>
      <div className="qhead">
        {(!wide || fromDay) && <button className="ib" onClick={onBack} aria-label={fromDay ? 'Voltar ao dia' : 'Voltar ao caderno'} style={{ marginLeft: -10 }}><Icon n="left" s={24} /></button>}
        <div className="saved grow" aria-live="polite" style={{ justifyContent: wide ? 'flex-start' : 'center' }}>{status === 'Salvo' && <Icon n="check" s={14} />}{status}</div>
        <button className="ib" onClick={() => setPinned(!pinned)} aria-label="Fixar nota" aria-pressed={pinned} style={{ color: pinned ? 'var(--accent)' : undefined }}><Icon n="pin" s={21} /></button>
        <button className="ib" onClick={() => void del()} aria-label="Excluir nota" style={{ marginRight: -10 }}><Icon n="trash" s={21} /></button>
      </div>
      <div className="eyebrow">{(note ? parseLocal(note.date) : day ? parseLocal(day) : new Date()).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase())}</div>
      <input className="ntitle" placeholder="Título (opcional)" aria-label="Título" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      {!text && <div className="chips" style={{ margin: '8px 0 4px' }}>{PROMPTS.map((p) => <button key={p} className="chip sm" onClick={() => { setText(p + '\n\n'); area.current?.focus(); }}>{p}</button>)}</div>}
      <textarea ref={area} className="nbody" placeholder="Escreva do jeito que vier…" aria-label="Texto da nota" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="nfoot">
        <div className="row between"><div><div className="eyebrow" style={{ marginBottom: 4 }}>Como eu estava</div>
          <div className="mf" role="group" aria-label="Como eu estava">{([1, 2, 3, 4, 5] as const).map((v) => <button key={v} className={mood === v ? 'sel' : ''} aria-label={COPY.scale.labels[v - 1]} aria-pressed={mood === v} onClick={() => setMood(mood === v ? undefined : v)}><Face v={v} s={26} /></button>)}</div></div>
          <span className="muted">{words(text)} palavras</span></div>
        <div className="chips">{tagsAll.map((g) => <button key={g} className={`chip sm ${tags.includes(g) ? 'sel' : ''}`} aria-pressed={tags.includes(g)} onClick={() => setTags(tags.includes(g) ? tags.filter((x) => x !== g) : [...tags, g])}>{tagLabel(g)}</button>)}</div>
      </div>
    </>
  );
}

function Inner(): ReactNode {
  const router = useRouter();
  const params = useSearchParams();
  const wide = useWide();
  const notes = useNotes();
  const factors = useFactors();
  const [q, setQ] = useState('');
  // Uma nota nova, ao ganhar id, segue no mesmo editor (mesma chave); a próxima nota nova recebe outra chave.
  const draft = useRef(0);
  const created = useRef<{ id: string; key: string } | null>(null);
  const prevWant = useRef(true);
  const [tag, setTag] = useState<string | null>(null);
  if (!notes || !factors) return <div aria-busy="true" />;

  const wantNew = params.get('nova') === '1';
  // Novo pedido de nota nova (vindo de uma nota aberta ou da lista): outra chave, editor em branco.
  // Enquanto a nota recém-criada ainda não tem o id na URL, a chave continua a mesma.
  if (wantNew && !prevWant.current) draft.current += 1;
  prevWant.current = wantNew;
  const selId = params.get('id');
  // Vindo do Histórico: `data` é o dia da nota nova; `de` é o dia para onde a seta volta.
  const okDay = (v: string | null): string | undefined => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && v <= todayLocal() ? v : undefined);
  const day = okDay(params.get('data'));
  const fromDay = okDay(params.get('de'));
  const keep = fromDay ? `&de=${fromDay}` : '';
  const tagsAll = factors.filter((f) => f.kind === 'tag' && f.active).map((f) => f.label);
  const used = [...new Set(notes.flatMap((n) => n.tags))];
  const needle = fold(q.trim());
  const list = notes.filter((n) => (!tag || n.tags.includes(tag)) && (!needle || fold(`${n.title} ${n.text}`).includes(needle)))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  const cur = selId ? notes.find((n) => n.id === selId) ?? null : null;
  const effective = wide && !wantNew && !cur ? list[0] ?? null : cur;
  const open = (id: string): void => router.replace(`/caderno?id=${id}`);
  const editing = wantNew || !!cur || (wide && !!effective);

  let last = '';
  const cards = list.length ? list.map((n) => {
    const m = n.pinned ? 'Fixadas' : new Date(n.createdAt).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const head = m !== last ? <div className="sec" key={`h${m}`} style={{ marginTop: last ? 18 : 6 }}><h2>{m}</h2></div> : null; last = m;
    return <div key={n.id}>{head}<Card n={n} active={wide && effective?.id === n.id && !wantNew} onOpen={() => open(n.id)} /></div>;
  }) : <div className="card flat" style={{ textAlign: 'center', padding: '30px 20px', marginTop: 14 }}><span style={{ color: 'var(--accent)' }}><Icon n="book" s={34} /></span><h2 className="title" style={{ margin: '10px 0 6px', fontSize: '1.5rem' }}>{notes.length ? 'Nada encontrado' : 'Seu caderno está vazio'}</h2><p className="sub">{notes.length ? 'Tente outra palavra ou tire o filtro.' : 'Escreva do jeito que vier. Não precisa estar organizado.'}</p></div>;

  const listPane = (
    <>
      <ViewSwitch on="n" />
      <label className="search"><Icon n="search" s={20} /><input id="sq" type="search" placeholder={`Buscar nas notas${wide ? '  ( / )' : ''}`} aria-label="Buscar nas notas" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {used.length > 0 && <div className="chips" style={{ margin: '12px 0 4px' }}>{used.map((t) => <button key={t} className={`chip sm ${tag === t ? 'sel' : ''}`} aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>{tagLabel(t)}</button>)}</div>}
      <div style={{ marginTop: 6 }}>{cards}</div>
    </>
  );
  const head = (
    <>
      <div className="hdr"><div className="eyebrow">{wide ? 'Caderno' : 'Histórico'}</div>
        <button className="btn primary sm" onClick={() => router.replace('/caderno?nova=1')}><Icon n="edit" s={16} /> Escrever{wide && <span className="kbd" style={{ background: 'transparent', color: 'inherit', borderColor: '#fff6' }}>N</span>}</button></div>
      <h1 className="title-lg">Caderno</h1><p className="sub" style={{ margin: `8px 0 ${wide ? 18 : 16}px` }}>{COPY.notebook.private}</p>
    </>
  );
  const editor = (
    <Editor key={wantNew ? `new${draft.current}` : effective && effective.id === created.current?.id ? created.current.key : effective?.id ?? 'none'} note={wantNew ? null : effective} tagsAll={tagsAll} wide={wide} day={wantNew ? day : undefined} fromDay={!!fromDay}
      onBack={() => (fromDay ? router.push(`/historico/${fromDay}`) : router.replace('/caderno'))} onSaved={(n) => { created.current = { id: n.id, key: `new${draft.current}` }; router.replace(`/caderno?id=${n.id}${keep}`); }} />
  );

  if (!wide) return editing ? <div style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100dvh - 40px)' }}>{editor}</div> : <>{head}{listPane}</>;
  return (
    <>
      {head}
      <div className="split"><div className="nl">{listPane}</div>
        <div className="ne">{editing ? editor : <div className="empty"><Icon n="book" s={38} /><p style={{ marginTop: 10 }}>Escolha uma nota ou escreva uma nova.</p></div>}</div></div>
    </>
  );
}

export default function CadernoPage(): ReactNode {
  return <Suspense fallback={<div aria-busy="true" />}><Inner /></Suspense>;
}
