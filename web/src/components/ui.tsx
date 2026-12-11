'use client';
/** Componentes visuais portados de prototype/ui.js: ícones, rostos, anel de 24 h e gráficos. */
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/** Baixa um arquivo gerado no aparelho (CSV, backup). */
export function download(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Alternador Dias | Caderno, usado no Histórico e no Caderno. */
export function ViewSwitch({ on }: { on: 'h' | 'n' }): ReactNode {
  const base = { flex: 1, display: 'grid', placeItems: 'center', minHeight: 40, borderRadius: 12 } as const;
  return (
    <div className="seg" style={{ margin: '0 0 14px' }}>
      <Link href="/historico" className={on === 'h' ? 'on' : ''} aria-current={on === 'h' ? 'page' : undefined} style={base}>Dias</Link>
      <Link href="/caderno" className={on === 'n' ? 'on' : ''} aria-current={on === 'n' ? 'page' : undefined} style={base}>Caderno</Link>
    </div>
  );
}

/**
 * Seletor segmentado de uma opção: o leitor de tela anuncia o grupo e qual está marcada.
 * Teclado como grupo de rádio: uma parada só no Tab; setas, Home e End trocam a opção.
 */
export function Seg<T extends string | number>({ label, value, options, onChange, style, className = '' }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; style?: CSSProperties; className?: string;
}): ReactNode {
  const current = Math.max(0, options.findIndex(([v]) => v === value));
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const n = options.length;
    const next = { ArrowRight: current + 1, ArrowDown: current + 1, ArrowLeft: current - 1, ArrowUp: current - 1, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const i = (next + n) % n;
    onChange(options[i]![0]);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[i]?.focus();
  };
  return (
    <div className={`seg ${className}`} role="radiogroup" aria-label={label} style={style} onKeyDown={onKeyDown}>
      {options.map(([v, t], i) => (
        <button key={String(v)} type="button" role="radio" aria-checked={value === v} tabIndex={i === current ? 0 : -1}
          className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{t}</button>
      ))}
    </div>
  );
}

const p = (d: string): string => `<path d="${d}"/>`;
export const ICONS: Record<string, string> = {
  sun: '<circle cx="12" cy="12" r="4"/>' + p('M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41'),
  moon: p('M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'),
  wave: p('M22 12h-4l-3 9L9 3l-3 9H2'),
  cal: '<rect x="3" y="4" width="18" height="18" rx="3"/>' + p('M16 2v4M8 2v4M3 10h18'),
  sliders: p('M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'),
  plus: p('M12 5v14M5 12h14'), x: p('M18 6 6 18M6 6l12 12'),
  left: p('m15 18-6-6 6-6'), right: p('m9 18 6-6-6-6'), down: p('m6 9 6 6 6-6'), check: p('M20 6 9 17l-5-5'),
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="3"/>' + p('M7 11V7a5 5 0 0 1 10 0v4'),
  shield: p('M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z'),
  file: p('M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z') + p('M14 2v4a2 2 0 0 0 2 2h4M8 13h8M8 17h8M8 9h2'),
  compass: '<circle cx="12" cy="12" r="10"/>' + p('m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z'),
  wind: p('M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2'),
  timer: '<circle cx="12" cy="14" r="8"/>' + p('M10 2h4M12 14l3-3'),
  heart: p('M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'),
  phone: p('M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z'),
  download: p('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3'),
  upload: p('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12'),
  cloud: p('M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9z'),
  trash: p('M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'),
  info: '<circle cx="12" cy="12" r="10"/>' + p('M12 16v-4M12 8h.01'),
  eyeoff: p('M9.88 9.88a3 3 0 1 0 4.24 4.24M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.5 13.5 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20'),
  bell: p('M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0'),
  palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/>' + p('M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.67 1.5-1.5 0-.4-.15-.77-.4-1.04-.23-.27-.37-.64-.37-1.04 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.48-9-10-9Z'),
  tag: p('M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42Z') + '<circle cx="7.5" cy="7.5" r="1"/>',
  list: p('M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'),
  smartphone: '<rect x="5" y="2" width="14" height="20" rx="3"/>' + p('M12 18h.01'),
  layers: p('m12 2 10 5-10 5L2 7l10-5ZM2 17l10 5 10-5M2 12l10 5 10-5'),
  edit: p('M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'),
  users: p('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75') + '<circle cx="9" cy="7" r="4"/>',
  play: p('m6 3 14 9-14 9Z'),
  search: '<circle cx="11" cy="11" r="8"/>' + p('m21 21-4.3-4.3'),
  pin: p('M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z'),
  book: p('M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20'),
};

export function Icon({ n, s = 22, className = '' }: { n: string; s?: number; className?: string }): ReactNode {
  return (
    <svg className={`ic ${className}`} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[n] ?? '' }} />
  );
}

export const pad = (n: number): string => String(n).padStart(2, '0');
/** Horas decimais → "HH:mm". */
export function fmtH(h: number): string {
  let m = Math.round((((h % 24) + 24) % 24) * 60);
  if (m >= 1440) m -= 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
export const fmtDur = (h: number): string => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} h${m % 60 ? ' ' + pad(m % 60) : ''}`; };
export const nf = (v: number, d = 1): string => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const toHours = (t: string | undefined, fallback: number): number => { if (!t) return fallback; const [h, m] = t.split(':').map(Number); return (h ?? 0) + (m ?? 0) / 60; };
export const ramp = (v: number): string => `var(--s${clamp(Math.round(v), 1, 5)})`;

/* ------------------------------- rostos -------------------------------- */
const MOUTH = ['M8 16.2c1.2-1.7 2.8-2.5 4-2.5s2.8.8 4 2.5', 'M8.5 15.6c1-.9 2.2-1.3 3.5-1.3s2.5.4 3.5 1.3', 'M8.5 15h7', 'M8.5 14c1 1 2.2 1.5 3.5 1.5s2.5-.5 3.5-1.5', 'M8 13.4c1.2 2 2.8 3 4 3s2.8-1 4-3'];
export function Face({ v, s = 40 }: { v: number; s?: number }): ReactNode {
  return (
    <svg className="fc" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" /><circle cx="9" cy="9.6" r=".9" fill="currentColor" /><circle cx="15" cy="9.6" r=".9" fill="currentColor" />
      <path d={MOUTH[clamp(v, 1, 5) - 1]} />
    </svg>
  );
}
export function Bars({ v }: { v: number }): ReactNode {
  return <span className="bars" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= v ? 'on' : ''} style={{ height: 6 + i * 5 }} />)}</span>;
}

/* ----------------------------- anel de 24 h ----------------------------- */
const ang = (h: number): number => (h / 24) * 2 * Math.PI - Math.PI / 2;
const pt = (c: number, r: number, h: number): [number, number] => [c + r * Math.cos(ang(h)), c + r * Math.sin(ang(h))];
function arc(c: number, r: number, h1: number, h2: number): string {
  const s = (((h2 - h1) % 24) + 24) % 24;
  if (s < 0.01) return '';
  const a = pt(c, r, h1), b = pt(c, r, h1 + s);
  return `M${a[0].toFixed(2)} ${a[1].toFixed(2)}A${r} ${r} 0 ${s > 12 ? 1 : 0} 1 ${b[0].toFixed(2)} ${b[1].toFixed(2)}`;
}
export interface DialMark { h: number; done: boolean }
export interface DialOpts { size?: number; sw?: number; bed?: number; wake?: number; marks?: DialMark[]; now?: number; interactive?: boolean; label?: string }
const iconIn = (n: string, x: number, y: number, col: string, size = 16): string =>
  `<svg x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`;

export function dialSvg(o: DialOpts): string {
  const size = o.size ?? 250, c = size / 2, sw = o.sw ?? 22, R = c - sw / 2 - 30;
  const grid = Array.from({ length: 24 }, (_, h) => { const a = pt(c, R + sw / 2 + 6, h), b = pt(c, R + sw / 2 + (h % 6 ? 9 : 13), h); return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="var(--line2)" stroke-width="${h % 6 ? 1 : 1.6}" stroke-linecap="round"/>`; }).join('');
  const lbl = [0, 6, 12, 18].map((h) => { const q = pt(c, R - sw / 2 - 13, h); return `<text x="${q[0]}" y="${q[1] + 3.5}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--mute)">${pad(h)}</text>`; }).join('');
  let s = `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="${o.interactive ? 'group' : 'img'}" aria-label="${o.label ?? 'Anel de 24 horas'}">
   <circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="var(--line)" stroke-width="${sw}"/>`;
  if (o.wake !== undefined && o.bed !== undefined) {
    s += `<path d="${arc(c, R, o.wake, o.bed)}" fill="none" stroke="var(--sun)" stroke-opacity=".28" stroke-width="${sw}" stroke-linecap="round"/>`;
    s += `<path d="${arc(c, R, o.bed, o.wake)}" fill="none" stroke="var(--night)" stroke-width="${sw}" stroke-linecap="round"/>`;
  }
  s += grid + lbl;
  (o.marks ?? []).forEach((m) => {
    const q = pt(c, R, m.h);
    s += `<g><circle cx="${q[0]}" cy="${q[1]}" r="${m.done ? 9 : 8}" fill="${m.done ? 'var(--accent)' : 'var(--surface)'}" stroke="${m.done ? 'var(--surface)' : 'var(--accent)'}" stroke-width="2"/>${m.done ? iconIn('check', q[0], q[1], '#fff', 12) : ''}</g>`;
  });
  if (o.now !== undefined) { const a = pt(c, R + sw / 2 + 20, o.now), b = pt(c, R + sw / 2 + 8, o.now); s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="var(--sand)" stroke-width="3.2" stroke-linecap="round"/>`; }
  if (o.interactive && o.bed !== undefined && o.wake !== undefined) {
    ([['bed', o.bed, 'moon', 'var(--night)'], ['wake', o.wake, 'sun', 'var(--sun)']] as const).forEach(([k, h, n, col]) => {
      const q = pt(c, R, h);
      s += `<g class="hd" data-h="${k}" tabindex="0" role="slider" aria-label="${k === 'bed' ? 'Hora de dormir' : 'Hora de acordar'}" aria-valuemin="0" aria-valuemax="1439" aria-valuenow="${Math.round(h * 60)}" aria-valuetext="${fmtH(h)}"><circle cx="${q[0]}" cy="${q[1]}" r="17" fill="${col}" stroke="var(--surface)" stroke-width="3"/>${iconIn(n, q[0], q[1], '#fff')}</g>`;
    });
  }
  return s + '</svg>';
}

/** Anel estático (Home) ou interativo (sono): arraste a lua e o sol, ou use as setas. */
export function Dial({ bed, wake, size = 250, marks, now, interactive, label, onChange, children }: {
  bed?: number; wake?: number; size?: number; marks?: DialMark[]; now?: number; interactive?: boolean; label?: string;
  onChange?: (v: { bed: number; wake: number }) => void; children?: ReactNode;
}): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<'bed' | 'wake' | null>(null);
  const [focus, setFocus] = useState<'bed' | 'wake' | null>(null);
  const cur = useRef({ bed: bed ?? 23, wake: wake ?? 7 });
  cur.current = { bed: bed ?? 23, wake: wake ?? 7 };
  useEffect(() => {
    if (focus && box.current) (box.current.querySelector(`[data-h="${focus}"]`) as HTMLElement | null)?.focus();
  });
  const toH = (e: React.PointerEvent): number => {
    const r = box.current!.getBoundingClientRect();
    let a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) + Math.PI / 2;
    if (a < 0) a += 2 * Math.PI;
    return (Math.round((a / (2 * Math.PI)) * 96) / 4) % 24;
  };
  const html = dialSvg({ size, bed, wake, marks, now, interactive, label });
  return (
    <div className="dial" style={{ margin: '0 auto' }}>
      <div ref={box} className="dial-svg" dangerouslySetInnerHTML={{ __html: html }}
        onPointerDown={interactive ? (e) => { const g = (e.target as Element).closest('[data-h]') as HTMLElement | null; if (!g) return; drag.current = g.dataset.h as 'bed' | 'wake'; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); e.preventDefault(); } : undefined}
        onPointerMove={interactive ? (e) => { if (drag.current && onChange) onChange({ ...cur.current, [drag.current]: toH(e) }); } : undefined}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        onKeyDown={interactive ? (e) => {
          const g = (e.target as Element).closest('[data-h]') as HTMLElement | null; if (!g || !onChange) return;
          const d = ({ ArrowUp: 0.25, ArrowRight: 0.25, ArrowDown: -0.25, ArrowLeft: -0.25, PageUp: 1, PageDown: -1 } as Record<string, number>)[e.key];
          if (d === undefined) return; e.preventDefault();
          const k = g.dataset.h as 'bed' | 'wake'; setFocus(k);
          onChange({ ...cur.current, [k]: (((cur.current[k] + d) % 24) + 24) % 24 });
        } : undefined} />
      {children && <div className="mid">{children}</div>}
    </div>
  );
}

/* ------------------------------- gráficos ------------------------------- */
export function smooth(pts: [number, number][]): string {
  if (pts.length < 3) return 'M' + pts.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L');
  let d = `M${pts[0]![0].toFixed(1)} ${pts[0]![1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i - 1] ?? pts[i]!, b = pts[i]!, c = pts[i + 1]!, e = pts[i + 2] ?? c, t = 0.18;
    d += `C${(b[0] + (c[0] - a[0]) * t).toFixed(1)} ${(b[1] + (c[1] - a[1]) * t).toFixed(1)} ${(c[0] - (e[0] - b[0]) * t).toFixed(1)} ${(c[1] - (e[1] - b[1]) * t).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  return d;
}
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

export interface TrendSeries { vals: (number | undefined)[]; color: string; dash?: string }
export interface TrendProps {
  n: number; w?: number; h?: number; label: string; series: TrendSeries[]; xl: (i: number) => string;
  band?: { lo: (number | undefined)[]; hi: (number | undefined)[]; color: string };
  base?: { lo: number; hi: number }[]; runs?: [number, number][];
}
/** Linha do tempo com faixa habitual, faixa do dia e sequências; arraste/toque para ler cada dia. */
export function TrendChart({ props, readout, idle }: { props: TrendProps; readout: (i: number) => ReactNode; idle: ReactNode }): ReactNode {
  const { n, label, series, xl, band, base, runs } = props, w = props.w ?? 346, h = props.h ?? 176, pl = 24, pr = 10, pt_ = 12, pb = 24, min = 1, max = 5;
  const X = (i: number): number => pl + (i * (w - pl - pr)) / Math.max(1, n - 1), Y = (v: number): number => pt_ + ((max - v) / (max - min)) * (h - pt_ - pb), step = (w - pl - pr) / Math.max(1, n - 1);
  const pts = (vals: (number | undefined)[]): [number, number][] => vals.flatMap((v, i) => (v === undefined || Number.isNaN(v) ? [] : [[X(i), Y(v)] as [number, number]]));
  let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">`;
  s += [1, 2, 3, 4, 5].map((v) => `<line x1="${pl}" x2="${w - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-dasharray="${v % 2 ? '' : '2 4'}"/>${v % 2 ? `<text x="${pl - 8}" y="${Y(v) + 3.5}" text-anchor="end">${v}</text>` : ''}`).join('');
  (runs ?? []).forEach(([a, b]) => { s += `<rect x="${X(a) - step / 2}" y="${pt_ - 6}" width="${X(b) - X(a) + step}" height="${h - pt_ - pb + 6}" rx="8" fill="var(--sun)" opacity=".14"/><text x="${(X(a) + X(b)) / 2}" y="${pt_ + 4}" text-anchor="middle" fill="var(--sun)" style="font-weight:700">${b - a + 1} dias seguidos</text>`; });
  if (base && base.every((b) => !Number.isNaN(b.lo))) { const hi = base.map((b, i): [number, number] => [X(i), Y(b.hi)]), lo = base.map((b, i): [number, number] => [X(i), Y(b.lo)]).reverse(); s += `<path d="${smooth(hi)}${smooth(lo).replace(/^M/, 'L')}Z" fill="var(--accent)" opacity=".09"/>`; }
  if (band) { const idx = band.hi.map((_, i) => i).filter((i) => band.hi[i] !== undefined && band.lo[i] !== undefined); const hi = idx.map((i): [number, number] => [X(i), Y(band.hi[i]!)]), lo = idx.map((i): [number, number] => [X(i), Y(band.lo[i]!)]).reverse(); if (hi.length > 1) s += `<path d="${smooth(hi)}${smooth(lo).replace(/^M/, 'L')}Z" fill="${band.color}" opacity=".16"/>`; }
  series.forEach((se) => { const q = pts(se.vals); if (q.length > 1) s += `<path class="ln draw" pathLength="1000" style="--len:1000" d="${smooth(q)}" stroke="${se.color}" ${se.dash ? `stroke-dasharray="${se.dash}"` : ''}/>`; if (n <= 14) q.forEach((c) => { s += `<circle cx="${c[0]}" cy="${c[1]}" r="3.2" fill="var(--surface)" stroke="${se.color}" stroke-width="2"/>`; }); });
  const every = Math.max(1, Math.round(n / 6));
  for (let i = 0; i < n; i += every) s += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${esc(xl(i))}</text>`;
  s += `<g class="scr" style="display:none"><line y1="${pt_}" y2="${h - pb}" stroke="var(--ink)" stroke-opacity=".3"/><circle r="5" fill="${series[0]?.color ?? 'var(--accent)'}" stroke="var(--surface)" stroke-width="2"/></g></svg>`;
  const [at, setAt] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent): void => {
    const svg = ref.current?.querySelector('svg'); if (!svg) return;
    const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * w;
    const i = clamp(Math.round((x - pl) / ((w - pl - pr) / Math.max(1, n - 1))), 0, n - 1);
    setAt(i);
    const g = svg.querySelector('.scr') as SVGGElement, line = g.querySelector('line')!, dot = g.querySelector('circle')!, v = series[0]?.vals[i];
    g.style.display = ''; line.setAttribute('x1', String(X(i))); line.setAttribute('x2', String(X(i))); dot.setAttribute('cx', String(X(i))); dot.setAttribute('cy', String(v !== undefined ? Y(v) : Y(3)));
  };
  return (
    <>
      <div className="readout" aria-live="polite">{at === null ? idle : readout(at)}</div>
      <div ref={ref} onPointerMove={move} onPointerDown={move}
        onPointerLeave={() => { setAt(null); const g = ref.current?.querySelector('.scr') as SVGGElement | null; if (g) g.style.display = 'none'; }}
        dangerouslySetInnerHTML={{ __html: s }} />
    </>
  );
}

export function SleepChart({ list, w = 346, h = 170 }: { list: { day: number; bed?: number; wake?: number; short?: boolean }[]; w?: number; h?: number }): ReactNode {
  const pl = 30, pr = 8, pt_ = 8, pb = 22, n = list.length, lo = 21, hi = 34;
  const X = (i: number): number => pl + ((i + 0.5) * (w - pl - pr)) / Math.max(1, n), Y = (v: number): number => pt_ + ((v - lo) / (hi - lo)) * (h - pt_ - pb), bw = Math.max(3, Math.min(14, ((w - pl - pr) / Math.max(1, n)) * 0.62));
  const bt = list.map((d) => (d.bed === undefined ? NaN : d.bed < 12 ? d.bed + 24 : d.bed)).filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
  const med = bt[bt.length >> 1] ?? 23;
  let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Horários de dormir e acordar por dia">`;
  ([[22, '22h'], [24, '00h'], [28, '04h'], [32, '08h']] as const).forEach(([v, t]) => { s += `<line x1="${pl}" x2="${w - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${pl - 6}" y="${Y(v) + 3.5}" text-anchor="end">${t}</text>`; });
  s += `<line x1="${pl}" x2="${w - pr}" y1="${Y(med)}" y2="${Y(med)}" stroke="var(--night)" stroke-dasharray="4 4" opacity=".7"/>`;
  list.forEach((d, i) => { if (d.bed === undefined || d.wake === undefined) return; const a = Y(d.bed < 12 ? d.bed + 24 : d.bed), b = Y(d.wake + 24); s += `<rect x="${X(i) - bw / 2}" y="${a}" width="${bw}" height="${Math.max(2, b - a)}" rx="${bw / 2}" fill="var(--night)" opacity="${d.short ? 0.55 : 0.9}"/>`; });
  const every = Math.max(1, Math.round(n / 6));
  for (let i = 0; i < n; i += every) s += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${list[i]!.day}</text>`;
  return <div dangerouslySetInnerHTML={{ __html: s + '</svg>' }} />;
}

export function Spark({ vals, color, w = 84, h = 30 }: { vals: (number | undefined)[]; color: string; w?: number; h?: number }): ReactNode {
  const v = vals.filter((x): x is number => x !== undefined);
  if (v.length < 2) return <svg width={w} height={h} aria-hidden="true" />;
  const mn = Math.min(...v), mx = Math.max(...v), r = mx - mn || 1;
  const pts = v.map((x, i): [number, number] => [2 + (i * (w - 4)) / (v.length - 1), h - 3 - ((x - mn) / r) * (h - 6)]);
  const last = pts[pts.length - 1]!;
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><path d={smooth(pts)} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" /><circle cx={last[0]} cy={last[1]} r={3} fill={color} /></svg>;
}
