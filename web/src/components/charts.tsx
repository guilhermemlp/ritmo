'use client';
/**
 * Gráficos do Acompanhar (RF-56): SVG e HTML próprios, sem biblioteca.
 *
 * Regras: uma série por gráfico, na cor de destaque do tema (a paleta da marca não passa no
 * teste de várias séries lado a lado; dimensões diferentes vão em gráficos separados). Linha de
 * 2 px, pontos de 8 px, grade discreta, eixo na escala original e sem cortes. Dias sem registro
 * quebram a linha (nada é interpolado) e aparecem como um traço no eixo. Toda informação do
 * gráfico também está em texto: leitura ao tocar/focar e uma tabela.
 */
import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { parseLocal } from '@/lib/dates';
import { SUFFICIENCY_LABEL, type DayPoint, type Sufficiency } from '@/lib/analysis';
import { nf } from '@/components/ui';

const dm = (date: string): string => { const d = parseLocal(date); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const longDate = (date: string): string => parseLocal(date).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });

/** Largura disponível do contêiner (o SVG desenha em pixels reais para manter texto e pontos nítidos). */
function useWidth(fallback = 340): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => { if (e) setW(Math.max(220, Math.round(e.contentRect.width))); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function SufficiencyBadge({ s }: { s: Sufficiency }): ReactNode {
  return <span className={`badge ${s === 'ok' ? '' : 'y'}`}>{SUFFICIENCY_LABEL[s]}</span>;
}

export interface LineScale { min: number; max: number; lo: string; mid: string; hi: string }

/**
 * Linha do tempo de uma dimensão (um valor por dia).
 * Toque, clique ou setas mostram o dia; Enter ou toque num ponto abre o dia (`onOpen`).
 */
export function DayLine({ points, scale, label, unit = '', hrefFor, onOpen, height = 190, compact = false }: {
  points: readonly DayPoint[]; scale: LineScale; label: string; unit?: string;
  hrefFor: (date: string) => string; onOpen: (date: string) => void; height?: number; compact?: boolean;
}): ReactNode {
  const [ref, W] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const n = points.length;
  // Largo: rótulos do eixo numa margem própria. Estreito: dentro do gráfico, com contorno da cor do fundo.
  const gutter = !compact && W >= 400;
  const padL = gutter ? 92 : 8, padR = 8, padT = 16, padB = 22;
  const H = height, iw = W - padL - padR, ih = H - padT - padB;
  const x = (i: number): number => padL + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number): number => padT + ih - ((v - scale.min) / (scale.max - scale.min)) * ih;
  // Muitos dias em pouco espaço: pontos menores para não virarem uma mancha (a linha continua 2 px).
  const r0 = n > 1 && iw / (n - 1) < 10 ? 2.5 : 4;
  const fmt = (v: number): string => `${nf(v, Number.isInteger(v) ? 0 : 1)}${unit}`;

  // Segmentos só entre dias consecutivos com valor: lacunas não viram linha.
  const segs: string[] = [];
  let cur = '';
  points.forEach((p, i) => {
    if (p.value === undefined) { if (cur) segs.push(cur); cur = ''; return; }
    cur += `${cur ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
  });
  if (cur) segs.push(cur);

  const grid = scale.max - scale.min === 4 ? [1, 2, 3, 4, 5] : [scale.min, (scale.min + scale.max) / 2, scale.max];
  const indexAt = (clientX: number, el: Element): number => {
    const r = el.getBoundingClientRect();
    const rel = (clientX - r.left) / Math.max(1, r.width);
    return Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1))));
  };
  const open = (i: number): void => { const p = points[i]; if (p && p.value !== undefined) onOpen(p.date); };
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step !== undefined) { e.preventDefault(); setSel((s) => Math.max(0, Math.min(n - 1, (s ?? n - 1) + step))); return; }
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); setSel(e.key === 'Home' ? 0 : n - 1); return; }
    if (e.key === 'Enter' && sel !== null) { e.preventDefault(); open(sel); }
  };
  const sp = sel !== null ? points[sel] : undefined;
  const readout = sp ? `${longDate(sp.date)}: ${sp.paused ? 'dia de folga' : sp.value === undefined ? 'sem registro' : `${fmt(sp.value)}${sp.n > 1 ? ` (mediana de ${sp.n} check-ins)` : ''}`}` : '';
  const filled = points.filter((p) => p.value !== undefined).length;

  return (
    <div className="dline">
      <div ref={ref} className="dline-plot" tabIndex={0} role="group" aria-roledescription="gráfico"
        aria-label={`${label}. ${filled} de ${n} dias com registro. Use as setas para percorrer os dias e Enter para abrir.`}
        onKeyDown={onKey} onBlur={() => setSel(null)}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {grid.map((g) => <line key={g} x1={padL} x2={W - padR} y1={y(g)} y2={y(g)} className={g === grid[0] ? 'ax' : 'gr'} />)}
          {points.map((p, i) => (p.value === undefined && !p.paused ? <line key={`m${i}`} x1={x(i)} x2={x(i)} y1={H - padB} y2={H - padB + 5} className="miss" /> : null))}
          {sel !== null && <line x1={x(sel)} x2={x(sel)} y1={padT} y2={H - padB} className="xh" />}
          {segs.map((d, i) => <path key={i} d={d} className="ln" />)}
          {points.map((p, i) => (p.value === undefined ? null : <circle key={i} cx={x(i)} cy={y(p.value)} r={sel === i ? 6 : r0} className="pt" />))}
          {!compact && <>
            {([[scale.max, scale.hi], [(scale.min + scale.max) / 2, scale.mid], [scale.min, scale.lo]] as const).map(([v, t]) => gutter
              ? <text key={t} x={padL - 10} y={y(v) + 4} className="tk" textAnchor="end">{t}</text>
              : <text key={t} x={padL} y={y(v) - 5} className="tk halo">{t}</text>)}
          </>}
          <text x={padL} y={H - 4} className="tk">{n ? dm(points[0]!.date) : ''}</text>
          {n > 2 && <text x={x(Math.floor((n - 1) / 2))} y={H - 4} className="tk" textAnchor="middle">{dm(points[Math.floor((n - 1) / 2)]!.date)}</text>}
          <text x={W - padR} y={H - 4} className="tk" textAnchor="end">{n ? dm(points[n - 1]!.date) : ''}</text>
          <rect x={0} y={0} width={W} height={H} fill="transparent" style={{ cursor: 'pointer', touchAction: 'pan-y' }}
            onPointerMove={(e: PointerEvent<SVGRectElement>) => setSel(indexAt(e.clientX, e.currentTarget))}
            onPointerLeave={(e: PointerEvent<SVGRectElement>) => { if (e.pointerType === 'mouse') setSel(null); }}
            onClick={(e: MouseEvent<SVGRectElement>) => { const i = indexAt(e.clientX, e.currentTarget); setSel(i); open(i); }} />
        </svg>
      </div>
      <p className="dline-read" aria-live="polite">{readout || (compact ? ' ' : 'Toque num ponto para ver o dia e abrir o registro.')}</p>
      <details className="dline-table">
        <summary>Ver em tabela</summary>
        <table>
          <caption className="sr-only">{label}</caption>
          <thead><tr><th scope="col">Dia</th><th scope="col">Valor</th></tr></thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.date}><th scope="row">{longDate(p.date)}</th>
                <td>{p.paused ? 'Dia de folga' : p.value === undefined ? 'Sem registro' : <Link href={hrefFor(p.date)}>{fmt(p.value)}</Link>}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export interface BarRow { key: string; label: string; count: number; pct: number }

/** Barras horizontais com rótulo e valor em texto (contagem e percentual). */
export function HBars({ rows, label, unit = 'registros' }: { rows: readonly BarRow[]; label: string; unit?: string }): ReactNode {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="hbars" aria-label={label}>
      {rows.map((r) => (
        <li key={r.key} aria-label={`${r.label}: ${r.count} ${r.count === 1 ? unit.replace(/s$/, '') : unit}, ${Math.round(r.pct * 100)}%`}>
          <span className="hb-l" aria-hidden="true">{r.label}</span>
          <span className="hb-t" aria-hidden="true">{r.count > 0 && <i style={{ width: `${(r.count / max) * 100}%` }} />}</span>
          <span className="hb-v" aria-hidden="true">{r.count} · {Math.round(r.pct * 100)}%</span>
        </li>
      ))}
    </ul>
  );
}

// ---------- Relações (RF-57) ----------

export interface AxisDef { min: number; max: number; label: string; lo: string; mid: string; hi: string; unit?: string; discrete: boolean }
export interface ScatterPoint { date: string; yDate: string; x: number; y: number }

/** Deslocamento visual fixo (não aleatório) para escalas discretas: o mesmo dia cai sempre no mesmo lugar. */
const jitter = (key: string, salt: number): number => {
  let h = salt;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 2654435761);
  return (((h >>> 0) % 1000) / 1000 - 0.5) * 2;
};
const fmtAxis = (a: AxisDef, v: number): string => `${nf(v, Number.isInteger(v) ? 0 : 1)}${a.unit ?? ''}`;

/**
 * Dispersão: um ponto por par de dias. A linha tracejada (opcional) liga a mediana de Y em cada
 * faixa de X com 3 dias ou mais: mostra a tendência sem supor uma reta.
 * Setas percorrem os pontos por data; Enter ou toque abre o dia.
 */
export function Scatter({ points, xa, ya, trend, label, onOpen, hrefFor, lagged }: {
  points: readonly ScatterPoint[]; xa: AxisDef; ya: AxisDef; trend: boolean; label: string;
  onOpen: (date: string) => void; hrefFor: (date: string) => string; lagged: boolean;
}): ReactNode {
  const [ref, W] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const gutter = W >= 400;
  const padL = gutter ? 92 : 10, padR = 12, padT = 14, padB = 40, H = 270;
  const iw = W - padL - padR, ih = H - padT - padB;
  // Escalas discretas ganham folga de 0,3 em cada ponta: o espalhamento visual (±0,18) fica dentro do quadro.
  const ex = xa.discrete ? 0.3 : 0, ey = ya.discrete ? 0.3 : 0;
  const sx = (v: number): number => padL + ((v - xa.min + ex) / (xa.max - xa.min + 2 * ex)) * iw;
  const sy = (v: number): number => padT + ih - ((v - ya.min + ey) / (ya.max - ya.min + 2 * ey)) * ih;
  const order = points.map((_, i) => i).sort((a, b) => points[a]!.date.localeCompare(points[b]!.date));
  const pos = points.map((p) => ({
    cx: sx(p.x + (xa.discrete ? jitter(p.date, 7) * 0.18 : 0)),
    cy: sy(p.y + (ya.discrete ? jitter(p.date, 13) * 0.18 : 0)),
  }));

  // Tendência: mediana de Y por faixa de X (valor da escala, ou hora inteira).
  const bins = new Map<number, number[]>();
  points.forEach((p) => { const k = xa.discrete ? Math.round(p.x * 2) / 2 : Math.round(p.x); bins.set(k, [...(bins.get(k) ?? []), p.y]); });
  const trendPts = [...bins.entries()].filter(([, v]) => v.length >= 3).sort(([a], [b]) => a - b)
    .map(([k, v]) => { const s = [...v].sort((a, b) => a - b), m = Math.floor(s.length / 2); return [k, s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2] as const; });

  const nearest = (clientX: number, clientY: number, el: Element): number | null => {
    const r = el.getBoundingClientRect(), mx = ((clientX - r.left) / Math.max(1, r.width)) * W, my = ((clientY - r.top) / Math.max(1, r.height)) * H;
    let best: number | null = null, bd = 24 * 24;
    pos.forEach((p, i) => { const d = (p.cx - mx) ** 2 + (p.cy - my) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (!points.length) return;
    const at = sel === null ? -1 : order.indexOf(sel);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step !== undefined) { e.preventDefault(); setSel(order[Math.max(0, Math.min(order.length - 1, at < 0 ? (step > 0 ? 0 : order.length - 1) : at + step))]!); return; }
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); setSel(order[e.key === 'Home' ? 0 : order.length - 1]!); return; }
    if (e.key === 'Enter' && sel !== null) { e.preventDefault(); onOpen(points[sel]!.yDate); }
  };
  const sp = sel !== null ? points[sel] : undefined;
  const when = (p: ScatterPoint): string => (lagged ? `${longDate(p.date)} → ${longDate(p.yDate)}` : longDate(p.date));
  const readout = sp ? `${when(sp)}: ${xa.label} ${fmtAxis(xa, sp.x)}; ${ya.label} ${fmtAxis(ya, sp.y)}` : '';
  const yTicks = [[ya.max, ya.hi], [(ya.min + ya.max) / 2, ya.mid], [ya.min, ya.lo]] as const;
  // Com margem, o rótulo fica centrado no traço da escala; sem margem (tela estreita), alinhado à borda para caber.
  const c = gutter && xa.discrete;
  const xTicks = [[xa.min, xa.lo, c ? 'middle' : 'start'], [(xa.min + xa.max) / 2, xa.mid, 'middle'], [xa.max, xa.hi, c ? 'middle' : 'end']] as const;
  const grid = (a: AxisDef): number[] => (a.max - a.min === 4 ? [1, 2, 3, 4, 5] : [a.min, (a.min + a.max) / 2, a.max]);

  return (
    <div className="dline">
      <div ref={ref} className="dline-plot" tabIndex={0} role="group" aria-roledescription="gráfico de dispersão"
        aria-label={`${label}. ${points.length} dias. Eixo horizontal: ${xa.label}; vertical: ${ya.label}. Use as setas para percorrer os dias e Enter para abrir.`}
        onKeyDown={onKey} onBlur={() => setSel(null)}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {grid(ya).map((g) => <line key={`y${g}`} x1={padL} x2={W - padR} y1={sy(g)} y2={sy(g)} className="gr" />)}
          {grid(xa).map((g) => <line key={`x${g}`} x1={sx(g)} x2={sx(g)} y1={padT} y2={H - padB} className="gr" />)}
          <line x1={padL} x2={W - padR} y1={H - padB} y2={H - padB} className="ax" />
          <line x1={padL} x2={padL} y1={padT} y2={H - padB} className="ax" />
          {trend && trendPts.length >= 2 && <path d={trendPts.map(([k, m], i) => `${i ? 'L' : 'M'}${sx(k).toFixed(1)},${sy(m).toFixed(1)}`).join('')} className="trend" />}
          {pos.map((p, i) => <circle key={points[i]!.date} cx={p.cx} cy={p.cy} r={sel === i ? 6 : 4} className="pt sc" />)}
          {yTicks.map(([v, t]) => gutter
            ? <text key={t} x={padL - 10} y={sy(v) + 4} className="tk" textAnchor="end">{t}</text>
            : <text key={t} x={padL + 2} y={sy(v) - 5} className="tk halo">{t}</text>)}
          {xTicks.map(([v, t, a]) => <text key={t} x={sx(v)} y={H - padB + 16} className="tk" textAnchor={a}>{t}</text>)}
          <text x={padL + iw / 2} y={H - 4} className="tk ttl" textAnchor="middle">{xa.label} →</text>
          <rect x={0} y={0} width={W} height={H} fill="transparent" style={{ cursor: 'pointer', touchAction: 'pan-y' }}
            onPointerMove={(e: PointerEvent<SVGRectElement>) => setSel(nearest(e.clientX, e.clientY, e.currentTarget))}
            onPointerLeave={(e: PointerEvent<SVGRectElement>) => { if (e.pointerType === 'mouse') setSel(null); }}
            onClick={(e: MouseEvent<SVGRectElement>) => { const i = nearest(e.clientX, e.clientY, e.currentTarget); setSel(i); if (i !== null) onOpen(points[i]!.yDate); }} />
        </svg>
      </div>
      <p className="dline-read" aria-live="polite">{readout || `Eixo vertical: ${ya.label}. Toque num ponto para ver e abrir o dia.`}</p>
      <details className="dline-table">
        <summary>Ver em tabela</summary>
        <table>
          <caption className="sr-only">{label}</caption>
          <thead><tr><th scope="col">Dia</th><th scope="col">{xa.label}</th><th scope="col">{ya.label}</th></tr></thead>
          <tbody>
            {order.map((i) => { const p = points[i]!; return (
              <tr key={p.date}><th scope="row"><Link href={hrefFor(p.yDate)}>{when(p)}</Link></th><td>{fmtAxis(xa, p.x)}</td><td>{fmtAxis(ya, p.y)}</td></tr>
            ); })}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export interface GroupRow { label: string; values: readonly number[]; dates: readonly string[]; median: number }

/**
 * Comparação de grupos: uma faixa por categoria, com cada dia como ponto, a mediana como traço
 * e, com 10 dias ou mais, a caixa do 1º ao 3º quartil. Mesma escala em todas as faixas.
 */
export function GroupStrips({ groups, axis, label, hrefFor }: { groups: readonly GroupRow[]; axis: AxisDef; label: string; hrefFor: (date: string) => string }): ReactNode {
  const [ref, W] = useWidth();
  const pad = 12, H = 46, iw = W - pad * 2;
  // Mesma folga da dispersão: o espalhamento das escalas discretas não passa da borda.
  const e = axis.discrete ? 0.3 : 0;
  const sx = (v: number): number => pad + ((v - axis.min + e) / (axis.max - axis.min + 2 * e)) * iw;
  const q = (s: number[], p: number): number => { const i = p * (s.length - 1), lo = Math.floor(i); return s[lo]! + (s[Math.ceil(i)]! - s[lo]!) * (i - lo); };
  return (
    <div className="dline" ref={ref}>
      <ul className="gstrips" aria-label={label}>
        {groups.map((g) => {
          const s = [...g.values].sort((a, b) => a - b);
          return (
            <li key={g.label} aria-label={`${g.label}: ${g.values.length} dias, mediana ${fmtAxis(axis, g.median)}`}>
              <div className="row between" aria-hidden="true"><span className="gs-l">{g.label}</span><span className="muted">mediana {fmtAxis(axis, g.median)} · {g.values.length} dias</span></div>
              <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
                <line x1={pad} x2={W - pad} y1={H / 2} y2={H / 2} className="gr" />
                {s.length >= 10 && <rect x={sx(q(s, 0.25))} y={H / 2 - 12} width={Math.max(2, sx(q(s, 0.75)) - sx(q(s, 0.25)))} height={24} rx={4} className="box" />}
                {g.values.map((v, i) => <circle key={g.dates[i]} cx={sx(v + (axis.discrete ? jitter(g.dates[i]!, 3) * 0.12 : 0))} cy={H / 2 + jitter(g.dates[i]!, 5) * 10} r={4} className="pt sc" />)}
                <line x1={sx(g.median)} x2={sx(g.median)} y1={H / 2 - 16} y2={H / 2 + 16} className="med" />
              </svg>
            </li>
          );
        })}
      </ul>
      <svg width={W} height={16} viewBox={`0 0 ${W} 16`} aria-hidden="true" style={{ display: 'block' }}>
        {([[axis.min, axis.lo, 'start'], [(axis.min + axis.max) / 2, axis.mid, 'middle'], [axis.max, axis.hi, 'end']] as const).map(([v, t, a]) => (
          <text key={t} x={a === 'start' ? Math.max(2, sx(v) - 8) : a === 'end' ? Math.min(W - 2, sx(v) + 8) : sx(v)} y={12} className="tk" textAnchor={a}>{t}</text>
        ))}
      </svg>
      <p className="note" style={{ marginTop: 6 }}>Cada ponto é um dia. Traço vertical: mediana{groups.some((g) => g.values.length >= 10) ? '; caixa: metade central dos dias' : ''}.</p>
      <details className="dline-table">
        <summary>Ver em tabela</summary>
        <table>
          <caption className="sr-only">{label}</caption>
          <thead><tr><th scope="col">Grupo</th><th scope="col">Dia</th><th scope="col">{axis.label}</th></tr></thead>
          <tbody>
            {groups.flatMap((g) => g.values.map((v, i) => (
              <tr key={`${g.label}${g.dates[i]}`}><th scope="row">{g.label}</th><td><Link href={hrefFor(g.dates[i]!)}>{longDate(g.dates[i]!)}</Link></td><td>{fmtAxis(axis, v)}</td></tr>
            )))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
