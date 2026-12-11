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
  const readout = sp ? `${longDate(sp.date)}: ${sp.paused ? 'dia de folga' : sp.value === undefined ? 'sem registro' : `${fmt(sp.value)}${sp.n > 1 ? ` (média de ${sp.n} check-ins)` : ''}`}` : '';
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
