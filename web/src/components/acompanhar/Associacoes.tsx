'use client';
/**
 * Acompanhar → Relações → Associações (RF-57): duas informações registradas, dia a dia.
 * Os cálculos ficam em `lib/analysis/relations` e `lib/analysis/stats`; aqui só a apresentação.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { dimension } from '@/lib/analysis';
import {
  DISCLAIMER, RELATIONS, VARS, VAR_KEYS, analyze, compatible, describeRelation, noComparison, pairCount,
  type Lag, type RelationResult, type VarKey,
} from '@/lib/analysis/relations';
import { MIN_GROUP_DAYS, PAIR_LEVEL_LABEL } from '@/lib/analysis/stats';
import { GroupStrips, Scatter, type AxisDef } from '@/components/charts';
import { Icon, Seg, nf } from '@/components/ui';
import { useEpisodesRange } from '@/lib/hooks';
import type { CheckIn, DateRange, PauseRange } from '@/types';

const axisOf = (k: VarKey): AxisDef => {
  const v = VARS[k];
  if (v.kind === 'category') throw new Error('categoria não tem eixo');
  const d = dimension(v.dim);
  return { min: d.min, max: d.max, label: v.label, lo: d.lo, mid: d.mid, hi: d.hi, unit: v.kind === 'hours' ? ' h' : '', discrete: v.kind === 'ordinal' };
};
const n2 = (v: number): string => nf(v, 2);
const days = (n: number): string => `${n} ${n === 1 ? 'dia' : 'dias'}`;
const GROUPS = [...new Set(RELATIONS.map((r) => r.group))];
const NONE: readonly never[] = [];

function Stat({ r }: { r: RelationResult }): ReactNode {
  const ci = r.ci ? ` · IC 95%: ${n2(r.ci.lo)} a ${n2(r.ci.hi)}` : '';
  if (r.kind === 'corr') return r.rho === undefined ? null : <p className="acp-stat"><b>ρ de Spearman = {n2(r.rho)}</b>{ci} · N = {r.n}</p>;
  if (r.effect === undefined) return null;
  return <p className="acp-stat"><b>{r.test === 'mann-whitney' ? `Delta de Cliff = ${n2(r.effect)}` : `Épsilon² = ${n2(r.effect)}`}</b>{ci} · N = {r.n}</p>;
}

export function Associacoes({ checkIns, pauses, period, onOpen }: {
  checkIns: readonly CheckIn[]; pauses: readonly PauseRange[]; period: DateRange; onOpen: (date: string) => void;
}): ReactNode {
  const [x, setX] = useState<VarKey>('sleepHours');
  const [y, setY] = useState<VarKey>('mood');
  const [lag, setLag] = useState<Lag>(0);
  // Grupos de relações sugeridas recolhidos; o da relação escolhida abre (e pode ser fechado).
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(['Sono']));
  // Episódios registrados à parte também marcam o dia como "com impulso ou episódio".
  const episodes = useEpisodesRange(period) ?? NONE;
  const r = useMemo(() => analyze(checkIns, pauses, period, x, y, lag, episodes), [checkIns, pauses, period, x, y, lag, episodes]);
  const counts = useMemo(() => RELATIONS.map((rel) => pairCount(checkIns, pauses, period, rel.x, rel.y, rel.lag ?? 0, episodes)), [checkIns, pauses, period, episodes]);
  const hrefFor = (d: string): string => `/historico/${d}`;
  const openGroupOf = (nx: VarKey, ny: VarKey): void => {
    const g = RELATIONS.find((rel) => rel.x === nx && rel.y === ny)?.group;
    if (g) setOpen((o) => new Set([...o, g]));
  };
  // Cada relação sugerida traz a própria defasagem; sem defasagem própria, volta ao mesmo dia.
  const pick = (nx: VarKey, ny: VarKey, l: Lag | undefined): void => { setX(nx); setY(ny); setLag(l ?? 0); openGroupOf(nx, ny); };
  const toggle = (g: string): void => setOpen((o) => { const n = new Set(o); if (n.has(g)) n.delete(g); else n.add(g); return n; });
  const onX = (nx: VarKey): void => { const ny = compatible(nx, y) ? y : VAR_KEYS.find((k) => compatible(nx, k))!; setX(nx); setY(ny); openGroupOf(nx, ny); };
  const onY = (ny: VarKey): void => { setY(ny); openGroupOf(x, ny); };
  const X = VARS[x], Y = VARS[y], night = X.night || Y.night;
  const title = `${X.label} × ${Y.label}`;
  const text = describeRelation(r);

  return (
    <div className="acp-rel">
      <p className="sub" style={{ margin: '0 0 6px' }}>Como duas informações dos seus registros variaram juntas, dia a dia. Uma associação mostra o que costuma aparecer junto; não mostra o que causa o quê.</p>

      <div className="sect">Relações sugeridas</div>
      {GROUPS.map((g, gi) => {
        const rels = RELATIONS.filter((rel) => rel.group === g), on = open.has(g);
        const has = rels.some((rel) => rel.x === x && rel.y === y);
        return (
          <div key={g} className="acp-grp">
            <button className="acp-grp-h" aria-expanded={on} aria-controls={`acp-grp-${gi}`} onClick={() => toggle(g)}>
              <span className="grow">{g}<small>{rels.length} relações{has && !on ? ' · inclui a escolhida' : ''}</small></span>
              <Icon n="right" s={18} />
            </button>
            {on && (
              <div className="chips" id={`acp-grp-${gi}`}>
                {rels.map((rel) => { const i = RELATIONS.indexOf(rel), sel = rel.x === x && rel.y === y; return (
                  <button key={rel.id} className={`chip sm ${sel ? 'sel' : ''}`} aria-pressed={sel} onClick={() => pick(rel.x, rel.y, rel.lag)}>
                    {VARS[rel.x].label} × {VARS[rel.y].label}<small>{days(counts[i]!)}{rel.lag ? ' · dia seguinte' : ''}</small>
                  </button>
                ); })}
              </div>
            )}
          </div>
        );
      })}

      <div className="sect">Ou escolha as duas</div>
      <div className="acp-pick">
        <label>Primeira
          <select value={x} onChange={(e) => onX(e.target.value as VarKey)}>
            {VAR_KEYS.map((k) => <option key={k} value={k}>{VARS[k].label}</option>)}
          </select>
        </label>
        <label>Segunda
          <select value={y} onChange={(e) => onY(e.target.value as VarKey)}>
            {VAR_KEYS.filter((k) => compatible(x, k)).map((k) => <option key={k} value={k}>{VARS[k].label}</option>)}
          </select>
        </label>
      </div>
      <Seg label="Quando" value={lag} onChange={setLag} style={{ marginTop: 10 }} options={[[0, 'Mesmo dia'], [1, 'Dia seguinte']] as const} />
      <p className="note" style={{ marginTop: 6 }}>
        {lag === 0 ? 'As duas informações do mesmo dia.' : `${X.label} de um dia e ${Y.label.toLowerCase()} do dia seguinte.`}
        {night && ' O sono registrado num dia é a noite que terminou nele: no "mesmo dia", a noite já fica ligada ao dia que veio depois dela.'}
        {night && !X.night && lag === 1 && ' Aqui, cada dia fica ligado à noite que veio depois dele.'}
      </p>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="acp-head"><h3 style={{ margin: 0 }}>{title}</h3>{noComparison(r)
          ? <span className="badge y">Sem comparação</span>
          : <span className={`badge ${r.level === 'descriptive' ? '' : 'y'}`}>{PAIR_LEVEL_LABEL[r.level]}</span>}</div>
        <Stat r={r} />
        <p className="note" style={{ margin: '6px 0 0' }}>
          {days(r.n)} com as duas informações, de {days(r.candidates)} possíveis no período
          {r.candidates > r.n ? ` · sem ${X.label.toLowerCase()}: ${r.withoutX} · sem ${Y.label.toLowerCase()}: ${r.withoutY}` : ''}.
        </p>

        {r.level !== 'none' && r.kind === 'corr' && !r.constant && (
          <div style={{ marginTop: 10 }}>
            <Scatter points={r.points} xa={axisOf(r.x)} ya={axisOf(r.y)} trend={r.rho !== undefined} label={title} onOpen={onOpen} hrefFor={hrefFor} lagged={lag === 1} />
            {r.rho !== undefined && <p className="note" style={{ marginTop: 4 }}>Linha tracejada: mediana de {Y.label.toLowerCase()} em cada faixa de {X.label.toLowerCase()} com 3 dias ou mais.{axisOf(r.x).discrete || axisOf(r.y).discrete ? ' Os pontos são levemente espalhados para não se sobreporem; o valor é o da escala.' : ''}</p>}
          </div>
        )}
        {r.level !== 'none' && r.kind === 'groups' && r.groups.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <GroupStrips groups={r.groups} axis={axisOf(r.out)} label={title} hrefFor={hrefFor} />
          </div>
        )}
        {r.kind === 'groups' && r.dropped.length > 0 && <p className="note">Fora da comparação (menos de {MIN_GROUP_DAYS} dias): {r.dropped.map((d) => `${d.label} (${days(d.n)})`).join(', ')}.</p>}

        <div style={{ marginTop: 10 }}>{text.map((t) => <p key={t} className="sub" style={{ margin: '6px 0 0' }}>{t}</p>)}</div>

        <details className="dline-table" style={{ marginTop: 12 }}>
          <summary>Como cada informação foi medida</summary>
          {[X, Y].map((v) => <p key={v.key} className="note" style={{ margin: '8px 0 0' }}><b>{v.label}.</b> {v.measure} Vários registros no dia: {v.aggregation.charAt(0).toLowerCase() + v.aggregation.slice(1)}</p>)}
        </details>
        <details className="dline-table">
          <summary>Como ler este resultado</summary>
          {r.kind === 'corr'
            ? <p className="note" style={{ margin: '8px 0 0' }}>O ρ (rô) de Spearman compara a ordem dos valores, não os valores em si: serve para escalas de 1 a 5 e não supõe uma linha reta. Vai de −1 a 1; perto de 0 quer dizer que, quando uma sobe, a outra não costuma subir nem descer junto. Até 0,1 (em valor absoluto) chamamos de praticamente nenhuma; até 0,3, fraca; até 0,5, moderada; acima, forte.</p>
            : <p className="note" style={{ margin: '8px 0 0' }}>Compara como {VARS[r.out].label.toLowerCase()} se distribuiu em cada categoria, sem transformar as categorias em números. Com dois grupos: teste de Mann-Whitney e delta de Cliff (de −1 a 1; positivo quando o primeiro grupo tende a valores mais altos). Com três ou mais: Kruskal-Wallis e épsilon² (de 0 a 1). Categorias com menos de {MIN_GROUP_DAYS} dias ficam de fora.</p>}
          <p className="note" style={{ margin: '8px 0 0' }}>O intervalo de 95% vem de 1.000 reamostras feitas em blocos de dias seguidos, porque dias vizinhos costumam se parecer. Não mostramos valor-p: como os dias não são independentes, ele sairia otimista. Os resultados são exploratórios e não são corrigidos para múltiplas comparações; por isso a lista de relações é fixa e não é ordenada pelos resultados.</p>
          <p className="note" style={{ margin: '8px 0 0' }}>Quantidade de dias: menos de 10 com as duas informações, nada é mostrado; de 10 a 19, só o gráfico; a partir de 20, a estimativa com intervalo; a partir de 30, mais dados para descrever. São critérios de uso, não garantias.</p>
        </details>
      </div>

      <p className="note" style={{ margin: '14px 0', textAlign: 'center' }}>{DISCLAIMER}</p>
    </div>
  );
}
