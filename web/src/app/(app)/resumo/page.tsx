'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { coverage, lastDays, type DimKey } from '@/lib/analysis';
import { episodeSummary, scaleSummary, sleepSummary, yesNoDays, type Count, type Run, type ScaleSummary } from '@/lib/analysis/summary';
import { sleepRegularity } from '@/lib/calculations';
import { parseLocal, todayLocal } from '@/lib/dates';
import { exportCsv } from '@/lib/db';
import { useCheckInsRange, useDaysRange, useEpisodesRange, useSettings } from '@/lib/hooks';
import { useUi } from '@/components/AppShell';
import { Icon, download, fmtDur } from '@/components/ui';
import type { Episode, LocalDate } from '@/types';

const dm = (d: LocalDate): string => { const x = parseLocal(d); return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`; };
const dias = (n: number): string => `${n} ${n === 1 ? 'dia' : 'dias'}`;
const run = (r: Run | undefined): string => (r ? `${dias(r.days)}${r.days > 1 ? ` (${dm(r.from)} a ${dm(r.to)})` : ` (${dm(r.from)})`}` : 'nenhum dia');
const list = (xs: Count[], max = 5): string => xs.slice(0, max).map((c) => `${c.label.toLowerCase()} (${c.count})`).join(' · ');
const URG = ['leve', 'moderada', 'forte', 'muito forte', 'intensa'];
const OUTCOME: Record<NonNullable<Episode['outcome']>, string> = { completed: 'Concluí como queria', interrupted: 'Interrompi', not_completed: 'Não consegui concluir' };
const SCALES: [DimKey, string][] = [['mood', 'Humor'], ['energy', 'Energia'], ['agitation', 'Agitação interna'], ['anxiety', 'Intensidade da ansiedade']];

function Scale({ t, s }: { t: string; s: ScaleSummary }): ReactNode {
  return (
    <div className="sumrow">
      <div className="kv"><span>{t}</span><b>{s.days ? `${dias(s.days)} com registro` : 'sem registro'}</b></div>
      {s.days > 0 && <p>Abaixo do habitual em {dias(s.below)} · no habitual em {s.usual} · acima em {s.above}. Algum registro “muito abaixo” em {dias(s.extremeLow)}; “muito acima” em {dias(s.extremeHigh)}. Maior sequência abaixo do habitual: {run(s.longestBelow)}; acima: {run(s.longestAbove)}.</p>}
    </div>
  );
}

export default function ResumoPage(): ReactNode {
  const router = useRouter();
  const { toast } = useUi();
  const { settings } = useSettings();
  const [p, setP] = useState(30);
  const [sec, setSec] = useState({ m: true, s: true, r: true, e: true });
  const period = lastDays(p, todayLocal());
  const data = useCheckInsRange(period);
  const eps = useEpisodesRange(period);
  const days = useDaysRange(period);
  if (!data || !eps || !days) return <div aria-busy="true" />;

  const { checkIns, pauses } = data;
  const cov = coverage(checkIns, pauses, period);
  // Ansiedade só existe no modo completo: entra quando há registro dela.
  const scales = SCALES.map(([k, t]) => [t, scaleSummary(checkIns, pauses, period, k)] as const).filter(([, s], i) => i < 3 || s.days > 0);
  const sleep = sleepSummary(checkIns, pauses, period);
  const reg = sleepRegularity(days);
  const active = days.filter((d) => !d.paused);
  const comp = active.filter((d) => d.completion);
  const med = active.filter((d) => d.medTaken !== undefined);
  const medTimed = active.filter((d) => d.lateMedication !== undefined);
  const yn = { exercise: yesNoDays(checkIns, pauses, period, 'exercise'), stressor: yesNoDays(checkIns, pauses, period, 'stressor'), caffeine: yesNoDays(checkIns, pauses, period, 'caffeine') };
  const ep = episodeSummary(eps, pauses, period, (o) => OUTCOME[o]);

  const Sw = ({ k, t }: { k: keyof typeof sec; t: string }): ReactNode => (
    <div className="li"><span className="grow">{t}</span><button className="sw" role="switch" aria-checked={sec[k]} aria-label={t} onClick={() => setSec({ ...sec, [k]: !sec[k] })} /></div>
  );
  const csv = async (): Promise<void> => { download(await exportCsv(period), `ritmo_${period.from}_a_${period.to}.csv`); toast('CSV exportado.'); };
  const of = (y: number, n: number, what: string): string => (n ? `${what} em ${y} de ${dias(n)} com resposta` : `${what}: sem resposta`);

  return (
    <>
      <div className="hdr"><div className="row"><button className="ib" aria-label="Voltar" onClick={() => router.push('/hoje')} style={{ marginLeft: -10 }}><Icon n="left" s={24} /></button><div className="eyebrow">Resumo</div></div></div>
      <h1 className="title-lg">Resumo para consulta</h1>
      <p className="sub" style={{ margin: '8px 0 16px' }}>Gerado no aparelho. Descreve o que foi registrado, sem conclusões. Você escolhe o que entra. As notas do Caderno nunca entram.</p>
      <div className="sumgrid">
        <div className="cfg">
          <div className="seg noprint" role="group" aria-label="Período do resumo">{[30, 60, 90].map((v) => <button key={v} className={p === v ? 'on' : ''} aria-pressed={p === v} onClick={() => setP(v)}>{v} dias</button>)}</div>
          <div className="list noprint" style={{ margin: '14px 0' }}>
            <Sw k="m" t="Humor, energia e ativação" /><Sw k="s" t="Sono" /><Sw k="r" t="Rotina e fatores do dia" /><Sw k="e" t="Episódios (pode ficar de fora)" />
          </div>
          <div className="noprint" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={() => window.print()}><Icon n="download" s={18} /> Gerar PDF</button>
            <button className="btn" onClick={() => void csv()}>Exportar CSV</button>
          </div>
        </div>
        <div>
          <div className="paper">
            <h1>Resumo de registros pessoais</h1>
            <p className="muted" style={{ color: '#566469' }}>{dm(period.from)} a {dm(period.to)} · {dias(cov.withRecord)} com registro de {dias(cov.days - cov.paused)}{cov.paused ? ` (${dias(cov.paused)} de folga, fora da contagem)` : ''}</p>
            {cov.withRecord === 0 && <p>Nenhum registro no período.</p>}

            {sec.m && cov.withRecord > 0 && <><h2>Humor, energia e ativação</h2>
              <p className="sm">Cada dia vale a mediana dos check-ins daquele dia. A escala é relativa ao habitual da própria pessoa: não é nota, e acima não é melhor nem pior.</p>
              {scales.map(([t, s]) => <Scale key={t} t={t} s={s} />)}</>}

            {sec.s && cov.withRecord > 0 && <><h2>Sono</h2>
              <div className="kv"><span>Noites com horário de dormir e acordar</span><b>{sleep.nights}</b></div>
              {sleep.nights > 0 && <>
                <div className="kv"><span>Duração (mediana; menor e maior)</span><b>{fmtDur(sleep.medianHours!)} · {fmtDur(sleep.minHours!)} a {fmtDur(sleep.maxHours!)}</b></div>
                <div className="kv"><span>Noites com menos de 6 h 30</span><b>{sleep.short} de {sleep.nights}</b></div>
                <div className="kv"><span>Variação da hora de dormir (desvio-padrão)</span><b>{reg.status === 'ok' ? `±${Math.round(reg.value.bedtimeSdMin)} min` : 'poucas noites'}</b></div>
              </>}
              {sleep.restDays > 0 && <p>Descanso ao acordar (1 = exausto, 5 = muito descansado; escala absoluta): 1–2 em {dias(sleep.restLow)} · 3 em {sleep.restMid} · 4–5 em {sleep.restHigh}, de {dias(sleep.restDays)} com resposta.</p>}</>}

            {sec.r && cov.withRecord > 0 && <><h2>Rotina e fatores do dia</h2>
              <p className="sm">Um dia conta como “sim” se algum check-in daquele dia marcou sim.</p>
              <div className="kv"><span>Cumpriu o essencial</span><b>{comp.length ? `sim ${comp.filter((d) => d.completion === 'yes').length} · em parte ${comp.filter((d) => d.completion === 'partial').length} · não ${comp.filter((d) => d.completion === 'no').length}` : 'sem resposta'}</b></div>
              {settings.usesMedication && <div className="kv"><span>Medicação como planejado</span><b>{med.length ? `${med.filter((d) => d.medTaken).length} de ${dias(med.length)}` : 'sem resposta'}</b></div>}
              {settings.usesMedication && medTimed.length > 0 && <div className="kv"><span>Tomada mais de 1 h depois do lembrete da manhã</span><b>{medTimed.filter((d) => d.lateMedication).length} de {dias(medTimed.length)}</b></div>}
              <p>{of(yn.stressor.yes, yn.stressor.answered, 'Evento estressante')}. {of(yn.caffeine.yes, yn.caffeine.answered, 'Cafeína')}. {of(yn.exercise.yes, yn.exercise.answered, 'Exercício')}.</p></>}

            {sec.e && <><h2>Episódios</h2>
              <div className="kv"><span>Total no período</span><b>{ep.total}{ep.total ? ` em ${dias(ep.days)}` : ''}</b></div>
              {ep.total > 0 && <>
                <p>Urgência: {ep.urgency.map((n, i) => `${URG[i]} ${n}`).join(' · ')}.</p>
                <p>Como estava antes (pode marcar mais de um): {ep.beforeAnswered ? `${list(ep.before)}, em ${ep.beforeAnswered} de ${ep.total} episódios com resposta.` : 'sem resposta.'}</p>
                <p>O que buscava: {ep.soughtAnswered ? `${list(ep.sought)}, em ${ep.soughtAnswered} de ${ep.total}.` : 'sem resposta.'}</p>
                <p>Como terminou: {ep.outcomeAnswered ? `${list(ep.outcome)}, em ${ep.outcomeAnswered} de ${ep.total}.` : 'sem resposta.'}</p>
              </>}</>}

            <div className="ft">Gerado no aparelho, sem envio a terceiros. Descrição de registros pessoais: não é diagnóstico nem recomendação de tratamento. Associações entre medidas não entram neste resumo; são exploratórias e ficam em Acompanhar → Relações, com o número de dias, o método e as limitações.</div>
          </div>
        </div>
      </div>
    </>
  );
}
