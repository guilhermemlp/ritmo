'use client';
/** Casca do app: barra lateral (≥ 960 px), barra inferior com botão de episódio, folhas, avisos, atalhos e paleta. */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { COPY } from '@/lib/copy/pt-BR';
import { seedDefaults } from '@/lib/sample';
import { THEME_BG } from '@/lib/theme-colors';
import { useReminders, useSettings } from '@/lib/hooks';
import { getSettings } from '@/lib/db';
import { useAutoSync } from '@/lib/sync/useSync';
import { Icon } from '@/components/ui';
import { EpisodeSheet } from '@/components/EpisodeSheet';
import type { Episode } from '@/types';

interface UiApi {
  toast: (msg: string, action?: { label: string; run: () => void }) => void;
  openSheet: (node: ReactNode) => void;
  closeSheet: () => void;
  openEpisode: (opts?: { onClose?: () => void; episode?: Episode }) => void;
  openPalette: () => void;
  brand: string;
}
const Ctx = createContext<UiApi | null>(null);
export function useUi(): UiApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useUi fora do AppShell');
  return c;
}

const SIDE = [
  { k: 'home', href: '/hoje', icon: 'sun', label: COPY.nav.today, grp: 'Agora' },
  // Acompanhar (evolução) e Histórico (cada registro) são coisas diferentes, lado a lado (RF-56).
  { k: 'track', href: '/acompanhar', icon: 'wave', label: COPY.nav.track, grp: 'Ao longo do tempo' },
  { k: 'history', href: '/historico', icon: 'cal', label: COPY.nav.history, grp: 'Ao longo do tempo' },
  { k: 'notes', href: '/caderno', icon: 'book', label: COPY.nav.notebook, grp: 'Registros', kb: 'N' },
  { k: 'summary', href: '/resumo', icon: 'file', label: COPY.nav.summary, grp: 'Registros' },
] as const;

const sectionOf = (path: string): string =>
  path.startsWith('/hoje') || path.startsWith('/check-in') ? 'home' : path.startsWith('/acompanhar') ? 'track'
    : path.startsWith('/historico') ? 'history' : path.startsWith('/caderno') ? 'notes' : path.startsWith('/resumo') ? 'summary'
      : path.startsWith('/ajustes') || path.startsWith('/pausa') ? 'settings' : '';

export function AppShell({ children }: { children: ReactNode }): ReactNode {
  const path = usePathname();
  const router = useRouter();
  const { settings, ready } = useSettings();
  useReminders(settings, ready);
  useAutoSync(ready);
  const [sheet, setSheet] = useState<{ node: ReactNode; closing: boolean } | null>(null);
  const [toastMsg, setToastMsg] = useState<{ msg: string; action?: { label: string; run: () => void } } | null>(null);
  const [palette, setPalette] = useState(false);
  const sheetClose = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /* tema, fonte, movimento */
  useEffect(() => {
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    // Barras do sistema (status e navegação no app instalado) com a mesma cor do fundo do app.
    // Sem `media`: o tema escolhido em Ajustes vale mais que o do sistema.
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
    const targets = metas.length ? [...metas] : [document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'theme-color' }))];
    for (const m of targets) { m.content = dark ? THEME_BG.dark : THEME_BG.light; m.removeAttribute('media'); }
    document.documentElement.style.setProperty('--fs', String(settings.fontScale));
    document.documentElement.dataset.motion = settings.motion ? 'on' : 'off';
    document.title = settings.privacy.discreet ? 'Notas' : 'Ritmo';
  }, [settings.theme, settings.fontScale, settings.motion, settings.privacy.discreet]);

  /* primeiro uso → onboarding */
  useEffect(() => { if (ready) void seedDefaults(); }, [ready]);
  useEffect(() => {
    if (!ready) return;
    const onOnboarding = path.startsWith('/onboarding');
    // Concluído: quem está no onboarding segue para o app. É o AppShell que navega ao fim do
    // primeiro uso (o onboarding e a conta só gravam), para não depender de qual leitura chega antes.
    if (settings.onboardingDone) { if (onOnboarding) router.replace('/hoje'); return; }
    // A volta do e-mail da conta (confirmação ou nova senha) chega em /ajustes/conta: não desviar.
    if (onOnboarding || path.startsWith('/ajustes/conta')) return;
    // O valor lido aqui pode estar um passo atrás de uma gravação recém-feita (fim do onboarding,
    // entrada numa conta com registros): confere no banco antes de mandar de volta ao início.
    let alive = true;
    void getSettings().then((s) => { if (alive && !s.onboardingDone) router.replace('/onboarding'); });
    return () => { alive = false; };
  }, [ready, settings.onboardingDone, router, path]);

  const reduced = (): boolean => !settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const closeSheet = useCallback(() => {
    setSheet((s) => (s ? { ...s, closing: true } : s));
    const done = (): void => { setSheet(null); const cb = sheetClose.current; sheetClose.current = null; cb?.(); };
    clearTimeout(timer.current);
    timer.current = setTimeout(done, reduced() ? 0 : 260);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.motion]);
  const openSheet = useCallback((node: ReactNode) => { clearTimeout(timer.current); setSheet({ node, closing: false }); }, []);
  const toast = useCallback((msg: string, action?: { label: string; run: () => void }) => {
    setToastMsg({ msg, action });
    setTimeout(() => setToastMsg(null), 5200);
  }, []);
  const openEpisode = useCallback((opts?: { onClose?: () => void; episode?: Episode }) => {
    sheetClose.current = opts?.onClose ?? null;
    openSheet(<EpisodeSheet key={opts?.episode?.id ?? 'novo'} episode={opts?.episode} onClose={closeSheet} />);
  }, [openSheet, closeSheet]);
  const openPalette = useCallback(() => setPalette(true), []);
  const brand = settings.privacy.discreet ? COPY.app.discreetName : COPY.app.name;

  /* atalhos de teclado */
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true); return; }
      if (e.key === 'Escape') { if (palette) setPalette(false); else if (sheet) closeSheet(); return; }
      const t = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || sheet || palette) return;
      if (!matchMedia('(min-width:960px)').matches) return;
      const k = e.key.toLowerCase();
      if (k === 'e') { e.preventDefault(); openEpisode(); }
      else if (k === 'c') { e.preventDefault(); router.push('/check-in'); }
      else if (k === 'n') { e.preventDefault(); router.push('/caderno?nova=1'); }
      else if (k === '/') { const s = document.getElementById('sq'); if (s) { e.preventDefault(); s.focus(); } }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [palette, sheet, closeSheet, openEpisode, router]);

  const api = useMemo<UiApi>(() => ({ toast, openSheet, closeSheet, openEpisode, openPalette, brand }), [toast, openSheet, closeSheet, openEpisode, openPalette, brand]);
  const sec = sectionOf(path);
  // Primeiro uso: o onboarding e a entrada na conta (aberta a partir dele) ficam sem menu.
  const bare = path.startsWith('/onboarding') || (ready && !settings.onboardingDone && path.startsWith('/ajustes/conta'));
  const inFlow = path.startsWith('/check-in');
  const viewCls = [inFlow ? 'page' : '', bare ? 'full' : ''].join(' ').trim();

  const tab = (href: string, k: string, icon: string, label: string): ReactNode => (
    <Link href={href} className={`tab ${sec === k ? 'on' : ''}`} aria-current={sec === k ? 'page' : undefined}><Icon n={icon} /><span>{label}</span></Link>
  );
  const groups = [...new Set(SIDE.map((s) => s.grp))];

  return (
    <Ctx.Provider value={api}>
      <div className="stage">
        <div id="app" className={bare ? 'nosb' : ''}>
          <aside className="side" id="side" aria-label="Navegação principal">
            <Link href="/hoje" className="brand" aria-label={`${brand}: ir para o início`}><i />{brand}</Link>
            <button className="btn warm" onClick={() => openEpisode()}><Icon n="plus" s={20} /> Registrar episódio <span className="kbd" style={{ marginLeft: 'auto', background: 'transparent', color: '#fff', borderColor: '#fff6' }}>E</span></button>
            <Link className="btn" href="/check-in"><Icon n="check" s={18} /> Fazer check-in <span className="kbd" style={{ marginLeft: 'auto' }}>C</span></Link>
            {groups.map((g) => (
              <div key={g}>
                <div className="lbl">{g}</div>
                {SIDE.filter((s) => s.grp === g).map((s) => (
                  <Link key={s.k} href={s.href} className={`sn ${sec === s.k ? 'on' : ''}`} aria-current={sec === s.k ? 'page' : undefined}>
                    <Icon n={s.icon} s={20} /><span>{s.label}</span>{'kb' in s && s.kb ? <span className="kbd">{s.kb}</span> : null}
                  </Link>
                ))}
              </div>
            ))}
            <div className="sp" />
            <button className="sn" onClick={() => setPalette(true)}><Icon n="search" s={20} /><span>Buscar e ir para…</span><span className="kbd">Ctrl K</span></button>
            <Link href="/ajustes" className={`sn ${sec === 'settings' ? 'on' : ''}`}><Icon n="sliders" s={20} /><span>{COPY.nav.settings}</span></Link>
          </aside>

          <main id="view" className={viewCls} tabIndex={-1}>{children}</main>

          {!bare && !inFlow && (
            <nav className="tabbar" aria-label="Navegação principal">
              {tab('/hoje', 'home', 'sun', COPY.nav.today)}{tab('/acompanhar', 'track', 'wave', COPY.nav.track)}
              <button className="fab" aria-label="Registrar episódio" onClick={() => openEpisode()}><Icon n="plus" s={28} /></button>
              {tab('/historico', 'history', 'cal', COPY.nav.history)}{tab('/caderno', 'notes', 'book', COPY.nav.notebook)}
            </nav>
          )}

          {sheet && (
            <div id="layer" className={sheet.closing ? 'closing' : ''}>
              <div className="scrim" onClick={closeSheet} />
              <div className="sheet" role="dialog" aria-modal="true" tabIndex={-1}>{sheet.node}</div>
            </div>
          )}
          {palette && <Palette onClose={() => setPalette(false)} />}
          {toastMsg && (
            <div className="toast" role="status"><span>{toastMsg.msg}</span>
              {toastMsg.action && <button onClick={() => { toastMsg.action!.run(); setToastMsg(null); }}>{toastMsg.action.label}</button>}
            </div>
          )}
        </div>
      </div>
    </Ctx.Provider>
  );
}

function Palette({ onClose }: { onClose: () => void }): ReactNode {
  const router = useRouter();
  const { openEpisode } = useUi();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const cmds: [string, string, () => void][] = [
    ['Hoje', 'sun', () => router.push('/hoje')], ['Acompanhar · Visão geral', 'wave', () => router.push('/acompanhar')],
    ['Acompanhar · Dimensões', 'wave', () => router.push('/acompanhar?secao=dimensoes')], ['Acompanhar · Relações', 'compass', () => router.push('/acompanhar?secao=relacoes')],
    ['Histórico', 'cal', () => router.push('/historico')], ['Caderno', 'book', () => router.push('/caderno')], ['Escrever uma nota', 'edit', () => router.push('/caderno?nova=1')],
    ['Resumo para consulta', 'file', () => router.push('/resumo')], ['Registrar episódio', 'plus', () => openEpisode()], ['Fazer check-in agora', 'check', () => router.push('/check-in')],
    ['Ajustes', 'sliders', () => router.push('/ajustes')], ['Modo Pausa', 'pause', () => router.push('/pausa')],
  ];
  const cur = cmds.filter((c) => c[0].toLowerCase().includes(q.toLowerCase()));
  const run = (i: number): void => { const c = cur[i]; if (!c) return; onClose(); c[2](); };
  return (
    <div id="layer">
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Buscar comando">
        <div className="pal">
          <div className="eyebrow" style={{ marginBottom: 10 }}>Ir para ou fazer</div>
          <input autoFocus placeholder="Digite um comando…" aria-label="Buscar comando" autoComplete="off" value={q}
            onChange={(e) => { setQ(e.target.value); setSel(0); }}
            onKeyDown={(e) => { if (e.key === 'ArrowDown') { setSel((s) => Math.min(cur.length - 1, s + 1)); e.preventDefault(); } else if (e.key === 'ArrowUp') { setSel((s) => Math.max(0, s - 1)); e.preventDefault(); } else if (e.key === 'Enter') run(sel); }} />
          <ul role="listbox">
            {cur.map(([t, i], k) => <li key={t}><button role="option" aria-selected={k === sel} className={k === sel ? 'on' : ''} onClick={() => run(k)}><Icon n={i} s={18} />{t}</button></li>)}
            {!cur.length && <li className="muted" style={{ padding: 12 }}>Nada encontrado</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
