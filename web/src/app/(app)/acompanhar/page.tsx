'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState, type ReactNode } from 'react';
import {
  DIMENSIONS, MIN_COMPARE_DAYS, MIN_DESCRIPTIVE, compareCoverage, coverage, dailySeries, dimension, dimensionsWithData,
  emotionFrequency, lastDays, levelDistribution, median, observations, periodLength, previousPeriod, seriesSufficiency,
  type Change, type DimKey,
} from '@/lib/analysis';
import { COPY } from '@/lib/copy/pt-BR';
import { parseLocal, todayLocal } from '@/lib/dates';
import { useCheckInsRange } from '@/lib/hooks';
import { DayLine, HBars, SufficiencyBadge } from '@/components/charts';
import { Associacoes } from '@/components/acompanhar/Associacoes';
import { PadroesPanel, type RelSub } from '@/components/acompanhar/Padroes';
import { TendenciasPanel } from '@/components/acompanhar/Tendencias';
import { Seg, nf } from '@/components/ui';
import type { CheckIn, DateRange, PauseRange } from '@/types';

type Secao = 'visao' | 'dimensoes' | 'relacoes';
type Preset = 7 | 14 | 30 | 90 | 'custom';

const SECOES = [['visao', 'Visão geral'], ['dimensoes', 'Dimensões'], ['relacoes', 'Relações']] as const;
const PRESETS = [[7, '7 dias'], [14, '14 dias'], [30, '30 dias'], [90, '90 dias'], ['custom', 'Personalizado']] as const;
/** Limite do período personalizado. */
const MAX_DAYS = 366;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const fmtDay = (d: string, withYear: boolean): string =>
  parseLocal(d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Lê e valida o período da URL. Personalizado inválido volta para os últimos 30 dias, com aviso. */
function readPeriod(q: URLSearchParams, today: string): { preset: Preset; period: DateRange; invalid: boolean } {
  const raw = q.get('periodo');
  if (raw === 'custom') {
    const de = q.get('de') ?? '', ate = q.get('ate') ?? '';
    const ok = DATE_RE.test(de) && DATE_RE.test(ate) && de <= ate && ate <= today && periodLength({ from: de, to: ate }) <= MAX_DAYS;
    return ok ? { preset: 'custom', period: { from: de, to: ate }, invalid: false } : { preset: 'custom', period: lastDays(30, today), invalid: true };
  }
  const n = ([7, 14, 30, 90] as const).find((x) => String(x) === raw) ?? 30;
  return { preset: n, period: lastDays(n, today), invalid: false };
}

function Delta({ ch, unit }: { ch?: Change; unit: [string, string] }): ReactNode {
  if (!ch) return null;
  const txt = ch.diff === 0 ? 'Igual ao período anterior' : `${plural(Math.abs(ch.diff), unit[0], unit[1])} a ${ch.diff > 0 ? 'mais' : 'menos'} que no período anterior (${ch.previous})`;
  return <p className="acp-delta">{txt}</p>;
}

function Empty({ children }: { children: ReactNode }): ReactNode {
  return <p className="sub" style={{ margin: '8px 0 0' }}>{children}</p>;
}

const NO_DATA = 'Você ainda não registrou informações suficientes sobre este aspecto.';
const NO_RECORDS = 'Não encontramos registros neste intervalo. Experimente selecionar outro período.';

// ---------- Visão geral ----------

function VisaoGeral({ checkIns, pauses, period, onOpen }: { checkIns: CheckIn[]; pauses: PauseRange[]; period: DateRange; onOpen: (d: string) => void }): ReactNode {
  const cov = coverage(checkIns, pauses, period);
  if (cov.records === 0) return <div className="card tint"><p className="sub" style={{ margin: 0 }}>{NO_RECORDS}</p></div>;

  const cmp = compareCoverage(cov, coverage(checkIns, pauses, previousPeriod(period)));
  const dims = dimensionsWithData(checkIns, pauses, period);
  const mood = dailySeries(checkIns, pauses, period, 'mood');
  const moodObs = observations(checkIns, pauses, period, 'mood');
  const med = median(moodObs);
  const emo = emotionFrequency(checkIns, pauses, period);
  const dist = levelDistribution(checkIns, pauses, period, 'mood');
  const eligible = cov.days - cov.paused;

  return (
    <>
      <div className="metrics">
        <div className="card"><div className="eyebrow">Check-ins</div><div className="num" style={{ margin: '8px 0 2px' }}>{cov.records}</div><p className="muted">no período</p><Delta ch={cmp?.records} unit={['check-in', 'check-ins']} /></div>
        <div className="card"><div className="eyebrow">Dias com registro</div><div className="num" style={{ margin: '8px 0 2px' }}>{cov.withRecord}</div><p className="muted">de {plural(eligible, 'dia', 'dias')}</p><Delta ch={cmp?.withRecord} unit={['dia', 'dias']} /></div>
        <div className="card"><div className="eyebrow">Cobertura</div><div className="num" style={{ margin: '8px 0 2px' }}>{cov.rate === undefined ? '—' : `${Math.round(cov.rate * 100)}%`}</div><p className="muted">{cov.paused ? `${plural(cov.paused, 'dia de folga', 'dias de folga')} fora da conta` : 'dos dias do período'}</p></div>
        <div className="card"><div className="eyebrow">Dimensões com dados</div><div className="num" style={{ margin: '8px 0 2px' }}>{dims.length}</div><p className="muted">de {DIMENSIONS.length} escalas</p></div>
      </div>
      {!cmp && <p className="note" style={{ marginTop: 10 }}>Sem comparação com o período anterior: é preciso pelo menos {MIN_COMPARE_DAYS} dias com registro em cada um.</p>}
      {cov.withRecord < MIN_DESCRIPTIVE && <div className="card tint" style={{ marginTop: 14 }}><p className="sub" style={{ margin: 0 }}>Você já possui alguns registros. Continue acompanhando para que seja possível observar padrões ao longo do tempo.</p></div>}

      <div className="sec"><h2>Variação do humor</h2></div>
      <div className="card">
        <div className="acp-head"><p className="muted" style={{ margin: 0 }}>{plural(moodObs.length, 'registro', 'registros')}{med !== undefined ? ` · mediana ${nf(med, Number.isInteger(med) ? 0 : 1)} (escala de 1 a 5)` : ''}</p><SufficiencyBadge s={seriesSufficiency(mood, moodObs.length)} /></div>
        {moodObs.length === 0 ? <Empty>{NO_DATA}</Empty> : <>
          <DayLine points={mood} scale={dimension('mood')} label="Variação do humor no período, de muito abaixo a muito acima do habitual" hrefFor={(d) => `/historico/${d}`} onOpen={onOpen} />
          <p className="note" style={{ marginTop: 6 }}>Cada ponto é a mediana dos check-ins do dia. Traço no eixo: dia sem registro de humor; a linha não liga dias com lacuna. Acima ou abaixo do habitual não quer dizer melhor ou pior.</p>
        </>}
      </div>

      <div className="acp-pair">
        <div>
          <div className="sec"><h2>Emoções mais registradas</h2></div>
          <div className="card">
            {emo.rows.length === 0 ? <Empty>{emo.base === 0 ? NO_DATA : 'Nenhuma emoção foi marcada neste período.'}</Empty> : <>
              <HBars rows={emo.rows.map((r) => ({ key: r.id, label: r.label, count: r.count, pct: r.pct }))} label="Emoções mais registradas no período" unit="check-ins" />
              <p className="note" style={{ marginTop: 10 }}>Percentual sobre os {emo.base} check-ins com o bloco Humor respondido. Um check-in pode ter várias emoções, por isso a soma pode passar de 100%. Contar quantas vezes não mede intensidade.</p>
            </>}
          </div>
        </div>
        <div>
          <div className="sec"><h2>Distribuição do humor no período</h2></div>
          <div className="card">
            {dist.total === 0 ? <Empty>{NO_DATA}</Empty> : <>
              <HBars rows={[...dist.levels].reverse().map((l) => ({ key: String(l.level), label: l.label, count: l.count, pct: l.pct }))} label="Quantas vezes cada nível de humor foi registrado" unit="check-ins" />
              <p className="note" style={{ marginTop: 10 }}>Quantas vezes cada nível apareceu, um por check-in ({dist.total} no total). Mostra a variação, que a média esconde.</p>
            </>}
          </div>
        </div>
      </div>
    </>
  );
}

// ---------- Dimensões ----------

function Dimensoes({ checkIns, pauses, period, onOpen }: { checkIns: CheckIn[]; pauses: PauseRange[]; period: DateRange; onOpen: (d: string) => void }): ReactNode {
  const withData = dimensionsWithData(checkIns, pauses, period);
  const [picked, setPicked] = useState<DimKey[] | null>(null);
  const shown = picked ?? withData.map((d) => d.key);
  const missing = DIMENSIONS.filter((d) => !withData.some((w) => w.key === d.key));
  const toggle = (k: DimKey): void => setPicked(shown.includes(k) ? shown.filter((x) => x !== k) : [...shown, k]);

  return (
    <>
      {withData.length === 0 ? <div className="card tint"><p className="sub" style={{ margin: 0 }}>{NO_RECORDS}</p></div> : <>
        <p className="sub" style={{ margin: '0 0 8px' }}>Cada dimensão tem o próprio gráfico e a própria escala: não dá para comparar uma com a outra pela altura da linha. Escolha quais ver.</p>
        <div className="chips" role="group" aria-label="Dimensões visíveis" style={{ marginBottom: 14 }}>
          {withData.map(({ key }) => <button key={key} className={`chip sm ${shown.includes(key) ? 'sel' : ''}`} aria-pressed={shown.includes(key)} onClick={() => toggle(key)}>{dimension(key).label}</button>)}
        </div>
        <div className="acp-dims">
          {DIMENSIONS.filter((d) => shown.includes(d.key)).map((d) => {
            const pts = dailySeries(checkIns, pauses, period, d.key);
            const obs = observations(checkIns, pauses, period, d.key);
            const med = median(obs);
            const unit = d.key === 'sleepHours' ? ' h' : '';
            return (
              <div className="card" key={d.key}>
                <div className="acp-head"><h3>{d.label}</h3><SufficiencyBadge s={seriesSufficiency(pts, obs.length)} /></div>
                <p className="muted" style={{ margin: '4px 0 2px' }}>{d.block} · {d.about}</p>
                <p className="muted" style={{ margin: '0 0 6px' }}>{plural(obs.length, 'observação', 'observações')}{med !== undefined ? ` · mediana ${nf(med, Number.isInteger(med) ? 0 : 1)}${unit}` : ''}</p>
                <DayLine points={pts} scale={d} unit={unit} height={160} label={`${d.label} no período, de ${d.lo.toLowerCase()} a ${d.hi.toLowerCase()}`} hrefFor={(x) => `/historico/${x}`} onOpen={onOpen} />
              </div>
            );
          })}
        </div>
        {missing.length > 0 && <p className="note" style={{ marginTop: 12 }}>Sem registros neste período: {missing.map((m) => m.label).join(', ')}.</p>}
      </>}
      <TendenciasPanel period={period} />
    </>
  );
}

// ---------- página ----------

function Inner(): ReactNode {
  const router = useRouter();
  const q = useSearchParams();
  const today = useMemo(() => todayLocal(), []);
  const secao: Secao = (SECOES.find(([k]) => k === q.get('secao'))?.[0]) ?? 'visao';
  const sub: RelSub = q.get('sub') === 'episodios' ? 'episodios' : q.get('sub') === 'explorar' ? 'explorar' : 'associacoes';
  const { preset, period, invalid } = readPeriod(q, today);
  // Carrega também o período anterior (comparação da Visão geral).
  const data = useCheckInsRange({ from: previousPeriod(period).from, to: period.to });

  const go = (patch: Record<string, string | undefined>): void => {
    const next = new URLSearchParams(q.toString());
    Object.entries(patch).forEach(([k, v]) => (v === undefined ? next.delete(k) : next.set(k, v)));
    router.replace(`/acompanhar?${next.toString()}`, { scroll: false });
  };
  const setPreset = (p: Preset): void => {
    if (p === 'custom') go({ periodo: 'custom', de: q.get('de') ?? period.from, ate: q.get('ate') ?? period.to });
    else go({ periodo: String(p), de: undefined, ate: undefined });
  };
  const onOpen = (d: string): void => router.push(`/historico/${d}`);

  const n = periodLength(period);
  const withYear = period.from.slice(0, 4) !== period.to.slice(0, 4) || period.to.slice(0, 4) !== today.slice(0, 4);

  return (
    <>
      <div className="hdr"><div className="eyebrow">{COPY.nav.track}</div></div>
      <h1 className="title-lg">Como seus registros<br />variam ao longo do tempo</h1>
      <Seg label="Seção" value={secao} onChange={(s) => go({ secao: s })} style={{ margin: '18px 0 12px' }} options={SECOES} />
      <Seg label="Período" value={preset} onChange={setPreset} options={PRESETS} className="acp-seg" />
      {/* O que depende de "hoje" só aparece no aparelho (o servidor roda em UTC e pode estar em outro dia). */}
      {data && preset === 'custom' && (
        <div className="acp-range">
          <label>De<input type="date" value={q.get('de') ?? period.from} max={today} onChange={(e) => go({ de: e.target.value })} /></label>
          <label>Até<input type="date" value={q.get('ate') ?? period.to} max={today} onChange={(e) => go({ ate: e.target.value })} /></label>
        </div>
      )}
      {data && invalid && <p className="note" role="alert" style={{ color: 'var(--sand-ink)' }}>Intervalo inválido: a data inicial deve vir antes da final, até hoje, com no máximo {MAX_DAYS} dias. Mostrando os últimos 30 dias.</p>}
      {data && <p className="acp-period" aria-live="polite">{fmtDay(period.from, withYear)} a {fmtDay(period.to, withYear)} · {plural(n, 'dia', 'dias')}</p>}

      {!data ? <div aria-busy="true" /> : data.total === 0 ? (
        <div className="card tint">
          <p className="sub" style={{ margin: 0 }}>Ainda não existem registros suficientes para apresentar sua evolução. Conforme você utilizar o Ritmo, seus dados aparecerão aqui.</p>
          <Link className="btn" href="/check-in" style={{ marginTop: 12 }}>Fazer check-in</Link>
        </div>
      ) : secao === 'visao' ? <VisaoGeral checkIns={data.checkIns} pauses={data.pauses} period={period} onOpen={onOpen} />
        : secao === 'dimensoes' ? <Dimensoes key={`${period.from}${period.to}`} checkIns={data.checkIns} pauses={data.pauses} period={period} onOpen={onOpen} />
          : <PadroesPanel period={period} sub={sub} onSub={(s) => go({ sub: s })}
            associacoes={<Associacoes checkIns={data.checkIns} pauses={data.pauses} period={period} onOpen={onOpen} />} />}

      <p className="note" style={{ margin: '18px 0', textAlign: 'center' }}>Descrições do que foi registrado. Não são diagnóstico, e coincidir não é causar.</p>
    </>
  );
}

export default function AcompanharPage(): ReactNode {
  return <Suspense fallback={<div aria-busy="true" />}><Inner /></Suspense>;
}
