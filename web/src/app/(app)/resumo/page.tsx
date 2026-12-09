'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { EXPOSURES, OUTCOMES, deviations, episodeStats, mean, sleepRegularity, topFindings } from '@/lib/calculations';
import { addDays, todayLocal, parseLocal } from '@/lib/dates';
import { exportCsv } from '@/lib/db';
import { useDays, useEpisodes, useSettings } from '@/lib/hooks';
import { useUi } from '@/components/AppShell';
import { Icon, download, fmtDur, nf } from '@/components/ui';
import type { DayRecord } from '@/types';

const lc = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const dm = (d: DayRecord): string => { const x = parseLocal(d.date); return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`; };
const defs = (a: (number | undefined)[]): number[] => a.filter((v): v is number => v !== undefined);

export default function ResumoPage(): ReactNode {
  const router = useRouter();
  const { toast } = useUi();
  const { settings } = useSettings();
  const all = useDays(60);
  const allEps = useEpisodes(60);
  const [p, setP] = useState(30);
  const [sec, setSec] = useState({ m: true, s: true, e: true, q: true });
  if (!all || !allEps) return <div aria-busy="true" />;

  const list = all.slice(-p), eps = allEps.filter((e) => e.date >= list[0]!.date);
  const withData = list.filter((d) => d.energy !== undefined || d.mood !== undefined);
  const dEn = deviations(all.map((d) => d.energy), { events: all.map((d) => d.stressor) });
  const st = episodeStats(eps, list), top = topFindings(all)[0];
  const reg = sleepRegularity(list);

  const p1 = st.status !== 'ok' ? 'Poucos episódios no período para descrever o que vem antes.'
    : `Os estados mais registrados antes dos episódios foram ${st.value.beforeFrequency.slice(0, 3).map((b) => lc(b.label)).join(', ')}. Sono curto no dia anterior: ${Math.round(st.value.shortSleepPrevShare * 100)}% dos episódios, contra ${Math.round(st.value.shortSleepAllShare * 100)}% de todos os dias.`;
  const sought = Object.entries(st.status === 'ok' ? st.value.soughtByEnergy : {}).map(([k, v]) => [k, v.low + v.mid + v.high] as const).filter(([k]) => k !== 'Não informado').sort((a, b) => b[1] - a[1]).slice(0, 2);
  const p2 = st.status !== 'ok' ? 'Poucos episódios para comparar.' : `O que se buscava variou: ${sought.map(([k, v]) => `${lc(k)} (${v})`).join(' e ')} foram as mais frequentes. Veja a relação com o estado do dia em Padrões.`;
  const p3 = dEn.status !== 'ok' ? 'Ainda há poucos dias para separar o que é sustentado do que é pontual.'
    : dEn.value.runs.length ? `A energia ficou fora da faixa habitual por ${dEn.value.runs.map((r) => r.end - r.start + 1).join(' e ')} dias seguidos; ${dEn.value.singles.length} oscilações foram isoladas, ${dEn.value.withEvent} ligadas a eventos.`
      : `Não houve sequência de 4 dias ou mais fora da faixa habitual; ${dEn.value.singles.length} oscilações isoladas.`;
  const p4 = top ? `A combinação que mais se destacou: ${lc(EXPOSURES[top.exposure].label)} e ${lc(OUTCOMES[top.outcome].label)} (${['no mesmo dia', 'no dia seguinte', 'dois dias depois'][top.lag]}), ${top.effect > 0 ? 'mais' : 'menos'} nos dias com. Coincidência observada, não causa.` : 'Dados insuficientes para comparar.';

  const Sw = ({ k, t }: { k: keyof typeof sec; t: string }): ReactNode => (
    <div className="li"><span className="grow">{t}</span><button className="sw" role="switch" aria-checked={sec[k]} aria-label={t} onClick={() => setSec({ ...sec, [k]: !sec[k] })} /></div>
  );
  const csv = async (): Promise<void> => { download(await exportCsv({ from: addDays(todayLocal(), -(p - 1)), to: todayLocal() }), `ritmo_${list[0]!.date}_a_${todayLocal()}.csv`); toast('CSV exportado.'); };

  return (
    <>
      <div className="hdr"><div className="row"><button className="ib" aria-label="Voltar" onClick={() => router.push('/hoje')} style={{ marginLeft: -10 }}><Icon n="left" s={24} /></button><div className="eyebrow">Resumo</div></div></div>
      <h1 className="title-lg">Resumo para consulta</h1>
      <p className="sub" style={{ margin: '8px 0 16px' }}>Gerado no aparelho. Você escolhe o que entra. As notas do Caderno nunca entram.</p>
      <div className="sumgrid">
        <div className="cfg">
          <div className="seg noprint">{[30, 60].map((v) => <button key={v} className={p === v ? 'on' : ''} onClick={() => setP(v)}>Últimos {v} dias</button>)}</div>
          <div className="list noprint" style={{ margin: '14px 0' }}>
            <Sw k="m" t="Métricas e tendências" /><Sw k="s" t="Sono" /><Sw k="e" t="Episódios (pode ficar de fora)" /><Sw k="q" t="Respostas às 4 perguntas" />
          </div>
          <div className="noprint" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={() => window.print()}><Icon n="download" s={18} /> Gerar PDF</button>
            <button className="btn" onClick={() => void csv()}>Exportar CSV</button>
          </div>
        </div>
        <div>
          <div className="paper">
            <h1>Resumo de acompanhamento</h1>
            <p className="muted" style={{ color: '#566469' }}>{dm(list[0]!)} a {dm(list[list.length - 1]!)} · {withData.length} dias com registro</p>
            {sec.m && <><h2>Métricas</h2>
              <div className="kv"><span>Humor médio</span><b>{withData.length ? nf(mean(defs(list.map((d) => d.mood)))) : '—'}/5</b></div>
              <div className="kv"><span>Energia média</span><b>{withData.length ? nf(mean(defs(list.map((d) => d.energy)))) : '—'}/5</b></div>
              <div className="kv"><span>Agitação média</span><b>{withData.length ? nf(mean(defs(list.map((d) => d.agitation)))) : '—'}/5</b></div>
              <div className="kv"><span>Cumpriu o essencial</span><b>{(() => { const c = list.filter((d) => d.completion); return c.length ? `${Math.round((c.filter((d) => d.completion === 'yes').length / c.length) * 100)}%` : '—'; })()}</b></div>
              {settings.usesMedication && <div className="kv"><span>Medicação no horário</span><b>{(() => { const m = list.filter((d) => d.medTaken !== undefined); return m.length ? `${Math.round((m.filter((d) => !d.lateMedication && d.medTaken).length / m.length) * 100)}%` : '—'; })()}</b></div>}</>}
            {sec.s && <><h2>Sono</h2>
              <div className="kv"><span>Duração média</span><b>{defs(list.map((d) => d.sleepHours)).length ? fmtDur(mean(defs(list.map((d) => d.sleepHours)))) : '—'}</b></div>
              <div className="kv"><span>Variação da hora de dormir</span><b>{reg.status === 'ok' ? `±${Math.round(reg.value.bedtimeSdMin)} min` : '—'}</b></div>
              <div className="kv"><span>Noites com menos de 6 h 30</span><b>{list.filter((d) => d.shortSleep).length}</b></div></>}
            {sec.e && <><h2>Episódios</h2>
              <div className="kv"><span>Total no período</span><b>{eps.length}</b></div>
              <div className="kv"><span>Urgência média</span><b>{eps.length ? `${nf(mean(eps.map((e) => e.urgency)))}/5` : '—'}</b></div></>}
            {sec.q && <><h2>Perguntas</h2>
              <p className="q">1. O que vem antes dos episódios mais intensos?</p><p>{sec.e ? p1 : 'Seção de episódios omitida.'}</p>
              <p className="q">2. A função do episódio muda com o estado?</p><p>{sec.e ? p2 : 'Seção de episódios omitida.'}</p>
              <p className="q">3. O que é sustentado e o que é pontual?</p><p>{p3}</p>
              <p className="q">4. Como sono, cafeína, exercício e estresse se relacionam com energia e ansiedade?</p><p>{p4}</p></>}
            <div className="ft">Gerado no aparelho, sem envio a terceiros. Descrição de registros pessoais, não é diagnóstico nem recomendação de tratamento.</div>
          </div>
        </div>
      </div>
    </>
  );
}
