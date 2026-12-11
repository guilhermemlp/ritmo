'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useUi } from '@/components/AppShell';
import { Icon, Seg, download } from '@/components/ui';
import { COPY, tagLabel } from '@/lib/copy/pt-BR';
import { addDays, todayLocal } from '@/lib/dates';
import { addFactor, createBackup, db, exportCsv, previewBackup, persistStorage, restoreBackup, toggleFactor, updateSettings, wipeAll } from '@/lib/db';
import { useFactors, useSettings } from '@/lib/hooks';
import { canPromptInstall, isInstalled, promptInstall, requestNotificationPermission } from '@/lib/utils/platform';
import { loadSampleData } from '@/lib/sample';
import { useSyncStatus } from '@/lib/sync/useSync';
import { AccountPanel } from '@/components/AccountPanel';
import { cloudConfigured, signOut } from '@/lib/sync/account';
import type { FactorKind, Settings, Slot } from '@/types';

const Sw = ({ on, set, label, sub }: { on: boolean; set: (v: boolean) => void; label: string; sub?: string }): ReactNode => (
  <div className="li"><span className="grow">{label}{sub && <small>{sub}</small>}</span><button className="sw" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} /></div>
);
const Field = ({ value, onChange, placeholder, label, type = 'text' }: { value: string; onChange: (v: string) => void; placeholder?: string; label: string; type?: string }): ReactNode => (
  <input type={type} aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} style={{ height: 50, borderRadius: 14, border: '1px solid var(--line2)', background: 'var(--surface)', padding: '0 14px', width: '100%', color: 'var(--ink)' }} />
);

export default function SecaoPage(): ReactNode {
  const router = useRouter();
  const { secao } = useParams<{ secao: string }>();
  const { settings: s, ready } = useSettings();
  const firstUse = ready && !s.onboardingDone && secao === 'conta';
  const { toast, brand } = useUi();
  const factors = useFactors();
  const [txt, setTxt] = useState('');
  // Só existe no navegador: ler depois de montar evita diferença entre o HTML do servidor e o do aparelho.
  const [installed, setInstalled] = useState(false);
  useEffect(() => { setInstalled(isInstalled()); }, []);
  const [txt2, setTxt2] = useState('');
  const [confirm, setConfirm] = useState('');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const syncOn = !!useSyncStatus().config?.enabled;
  // Ações que substituem tudo o que está no aparelho pedem um segundo toque quando já há registros.
  const records = useLiveQuery(async () => (await db().checkIns.count()) + (await db().episodes.count()) + (await db().notes.count()), []);
  const [sampleArmed, setSampleArmed] = useState(false);
  const [restoreFile, setRestoreFile] = useState<{ name: string; text: string; total: number } | null>(null);
  const doRestore = async (text: string): Promise<void> => {
    try { const r = await restoreBackup(text); toast(`Restaurado: ${r.checkIns} check-ins, ${r.episodes} episódios, ${r.notes} notas.`); } catch (err) { toast((err as Error).message); }
  };
  const doSample = async (): Promise<void> => { await loadSampleData(); toast('Dados de exemplo carregados (fictícios).'); router.push('/hoje'); };
  const up = (p: Partial<Omit<Settings, 'id' | 'schemaVersion'>>): void => { void updateSettings(p); };

  let body: ReactNode = null, title = 'Ajustes';
  if (secao === 'modo') {
    title = 'Modo de registro';
    body = (
      <div className="opts" style={{ marginTop: 18 }}>
        {([['essential', 'Essencial', 'Humor, energia, sono e o essencial do dia. Até 90 s.'], ['complete', 'Completo', 'Soma ansiedade, despertares, cafeína, exercício e horário da dose. Até 2 min.']] as const).map(([k, t, d]) => (
          <button key={k} className={`opt ${s.mode === k ? 'sel' : ''}`} aria-pressed={s.mode === k} onClick={() => up({ mode: k })} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}><b>{t}</b><span className="sub" style={{ fontWeight: 400, fontSize: '.88rem' }}>{d}</span></button>
        ))}
      </div>
    );
  } else if (secao === 'blocos') {
    title = 'Blocos do check-in';
    body = (
      <>
        <p className="sub" style={{ margin: '8px 0 16px' }}>Os cinco blocos padrão ficam sempre disponíveis. Ative os opcionais que fizerem sentido para você.</p>
        <div className="list">
          <Sw on={s.optionalBlocks.impulsivity} set={(v) => up({ optionalBlocks: { ...s.optionalBlocks, impulsivity: v } })} label="06 · Impulsividade e compulsividade" sub="Registro de episódios" />
          <Sw on={s.optionalBlocks.routine} set={(v) => up({ optionalBlocks: { ...s.optionalBlocks, routine: v } })} label="07 · Rotina, medicação e consumo" sub="Medicação, cafeína, exercício, estressores" />
          <Sw on={s.optionalBlocks.cycle} set={(v) => up({ optionalBlocks: { ...s.optionalBlocks, cycle: v } })} label="08 · Ciclo menstrual" sub="Fase e sensações físicas" />
        </div>
        <div className="list" style={{ marginTop: 12 }}><Sw on={s.usesMedication} set={(v) => up({ usesMedication: v })} label="Uso medicação" sub="Mostra as perguntas de medicação" /></div>
      </>
    );
  } else if (secao === 'lembretes') {
    title = 'Lembretes';
    const NAME: Record<Slot, string> = { morning: 'Manhã', midday: 'Meio do dia', evening: 'Noite' };
    body = (
      <>
        <div className="list" style={{ marginTop: 18 }}>{(['morning', 'midday', 'evening'] as Slot[]).map((k) => (
          <div className="li" key={k}><span className="grow"><b>{NAME[k]}</b></span>
            <input type="time" aria-label={`Horário ${NAME[k]}`} value={s.reminders[k].time} onChange={(e) => up({ reminders: { ...s.reminders, [k]: { ...s.reminders[k], time: e.target.value } } })} style={{ height: 40, borderRadius: 10, border: '1px solid var(--line2)', background: 'var(--surface)', color: 'var(--ink)', padding: '0 8px' }} />
            <button className="sw" role="switch" aria-checked={s.reminders[k].enabled} aria-label={NAME[k]} onClick={() => { const on = !s.reminders[k].enabled; up({ reminders: { ...s.reminders, [k]: { ...s.reminders[k], enabled: on } } }); if (on) void requestNotificationPermission(); }} /></div>
        ))}</div>
        <div className="banner" style={{ marginTop: 12 }}><Icon n="info" s={20} /><span>{COPY.reminders.limits}</span></div>
        <p className="note" style={{ marginTop: 12 }}>Com o modo discreto, o texto do aviso é neutro: “{COPY.privacy.reminderNeutral}”.</p>
      </>
    );
  } else if (secao === 'fatores') {
    title = 'Meus fatores';
    const grp = (kind: FactorKind, t: string): ReactNode => (
      <>
        <div className="sec"><h2>{t}</h2></div>
        <div className="list">{(factors ?? []).filter((f) => f.kind === kind).map((f) => <div className="li" key={f.id}><span className="grow">{f.kind === 'tag' ? tagLabel(f.label) : f.label}</span><button className="sw" role="switch" aria-checked={f.active} aria-label={f.kind === 'tag' ? tagLabel(f.label) : f.label} onClick={() => void toggleFactor(f.id)} /></div>)}</div>
        <div className="row" style={{ marginTop: 8 }}><Field label={`Novo fator em ${t}`} placeholder="Novo fator" value={kind === txt2 ? txt : ''} onChange={(v) => { setTxt2(kind); setTxt(v); }} />
          <button className="btn sm" onClick={async () => { if (txt2 === kind && txt.trim()) { await addFactor(kind, txt); setTxt(''); } }}>Adicionar</button></div>
      </>
    );
    body = <><p className="sub" style={{ margin: '8px 0' }}>Crie o seu vocabulário. Aparece nos check-ins e nos episódios.</p>{grp('substance', 'O que consumo')}{grp('trigger', 'O que antecede')}{grp('tag', 'Marcas do dia e do Caderno')}</>;
  } else if (secao === 'minha-lista') {
    title = 'Minha lista';
    body = (
      <>
        <p className="sub" style={{ margin: '8px 0 14px' }}>O que costuma ajudar você, nas suas palavras. Aparece depois de registrar um episódio.</p>
        <div className="list">{s.coping.map((c, i) => <div className="li" key={c + i}><span className="grow">{c}</span><button className="ib" aria-label={`Remover ${c}`} onClick={() => up({ coping: s.coping.filter((_, j) => j !== i) })}><Icon n="trash" s={18} /></button></div>)}</div>
        <div className="row" style={{ marginTop: 12 }}><Field label="Novo item" placeholder="O que costuma ajudar?" value={txt} onChange={setTxt} /><button className="btn sm" onClick={() => { if (txt.trim()) { up({ coping: [...s.coping, txt.trim()] }); setTxt(''); } }}>Adicionar</button></div>
      </>
    );
  } else if (secao === 'contato') {
    title = 'Contato de apoio';
    body = (
      <>
        <p className="sub" style={{ margin: '8px 0 14px' }}>Alguém de confiança para ligar com um toque.</p>
        <div className="stack"><Field label="Nome" placeholder="Nome" value={s.support?.name ?? ''} onChange={(v) => up({ support: { name: v, phone: s.support?.phone ?? '' } })} />
          <Field label="Telefone" placeholder="+55 11 90000-0000" type="tel" value={s.support?.phone ?? ''} onChange={(v) => up({ support: { name: s.support?.name ?? '', phone: v } })} /></div>
      </>
    );
  } else if (secao === 'privacidade') {
    title = 'Modo discreto';
    body = (
      <>
        <div className="list" style={{ marginTop: 18 }}><Sw on={s.privacy.discreet} set={(v) => up({ privacy: { ...s.privacy, discreet: v } })} label="Modo discreto" sub="Nome e avisos neutros" /></div>
        <div className="sec"><h2>Como aparece um aviso</h2></div>
        <div className="notif"><span className="ap" style={{ background: s.privacy.discreet ? '#586870' : 'var(--accent)' }}><Icon n={s.privacy.discreet ? 'list' : 'sun'} s={20} /></span><div><b>{brand}</b><div className="sub">{s.privacy.discreet ? COPY.privacy.reminderNeutral : 'Hora do check-in da noite.'}</div></div></div>
      </>
    );
  } else if (secao === 'dados') {
    title = 'Dados e backup';
    const range = { from: addDays(todayLocal(), -364), to: todayLocal() };
    body = (
      <>
        <div className="banner" style={{ margin: '14px 0' }}><Icon n="shield" s={20} /><span>{syncOn ? 'Seus dados ficam neste aparelho e salvos na sua conta.' : 'Seus dados ficam só neste aparelho.'} Armazenamento protegido contra limpeza: <b>{persisted === null ? 'verificar abaixo' : persisted ? 'ativo' : 'não concedido'}</b>.</span></div>
        <button className="btn" onClick={async () => setPersisted(await persistStorage())}>Verificar armazenamento protegido</button>
        <button className="btn" onClick={async () => { download(await exportCsv(range), `ritmo_${range.to}.csv`); toast('CSV exportado.'); }}><Icon n="download" s={18} /> Exportar CSV</button>
        <button className="btn" onClick={async () => { download(await createBackup(), `ritmo-backup_${todayLocal()}.json`); toast('Backup gerado.'); }}><Icon n="download" s={18} /> Fazer backup (JSON)</button>
        <label className="btn" style={{ cursor: 'pointer' }}><Icon n="upload" s={18} /> Restaurar backup
          <input type="file" accept="application/json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''; // o mesmo arquivo pode ser escolhido de novo
            if (!f) return;
            const text = await f.text();
            // Arquivo inválido avisa na hora; válido, com registros no aparelho, pede confirmação antes de substituir.
            let total: number;
            try { const r = await previewBackup(text); total = r.checkIns + r.episodes + r.notes; } catch (err) { toast((err as Error).message); return; }
            if (records) setRestoreFile({ name: f.name, text, total }); else await doRestore(text);
          }} /></label>
        {restoreFile && (
          <div className="card warm" role="alert" style={{ margin: '4px 0 10px' }}>
            <b>Substituir os dados deste aparelho?</b>
            <p className="sub" style={{ margin: '4px 0 10px' }}>{records === 1 ? 'O registro atual' : `Os ${records} registros atuais`} (check-ins, episódios e notas) {records === 1 ? 'será trocado' : 'serão trocados'} pelo conteúdo do arquivo “{restoreFile.name}” ({restoreFile.total} {restoreFile.total === 1 ? 'registro' : 'registros'}). Registros feitos depois desse backup se perdem, a menos que estejam salvos na sua conta.</p>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn danger sm" onClick={async () => { const t = restoreFile.text; setRestoreFile(null); await doRestore(t); }}>Substituir</button>
              <button className="btn sm" onClick={() => setRestoreFile(null)}>Cancelar</button>
            </div>
          </div>
        )}
        <div className="sec"><h2>Para explorar</h2></div>
        {sampleArmed && records ? (
          <div className="card warm" role="alert">
            <b>Apagar {records === 1 ? 'seu registro' : `seus ${records} registros`}?</b>
            <p className="sub" style={{ margin: '4px 0 10px' }}>Os dados de exemplo substituem tudo o que está neste aparelho. Faça um backup antes se quiser guardar.</p>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn danger sm" onClick={() => { setSampleArmed(false); void doSample(); }}>Apagar e carregar</button>
              <button className="btn sm" onClick={() => setSampleArmed(false)}>Cancelar</button>
            </div>
          </div>
        ) : <button className="btn" disabled={syncOn} onClick={() => { if (records) setSampleArmed(true); else void doSample(); }}>Carregar dados de exemplo</button>}
        <p className="note" style={{ marginTop: 8 }}>{syncOn ? 'Indisponível com a conta ligada, para os dados fictícios não se misturarem aos seus.' : 'Substitui os dados atuais por 60 dias fictícios, só para ver as telas de análise.'}</p>
        <div className="sec"><h2>Apagar tudo</h2></div>
        {syncOn && <p className="note" style={{ margin: '0 0 8px' }}>Apaga só neste aparelho e sai da conta aqui. O que está salvo na conta continua lá. Para apagar a conta, use Ajustes → Conta.</p>}
        <div className="row"><Field label="Digite APAGAR para confirmar" placeholder="Digite APAGAR" value={confirm} onChange={setConfirm} />
          <button className="btn danger sm" disabled={confirm !== 'APAGAR'} onClick={async () => { if (cloudConfigured()) await signOut().catch(() => undefined); await wipeAll(); setConfirm(''); toast('Tudo foi apagado.'); router.replace('/onboarding'); }}><Icon n="trash" s={18} /> Apagar</button></div>
      </>
    );
  } else if (secao === 'aparencia') {
    title = 'Aparência';
    body = (
      <>
        <div className="sec"><h2>Tema</h2></div>
        <Seg label="Tema" value={s.theme} onChange={(k) => up({ theme: k })}
          options={[['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Escuro']] as const} />
        <div className="sec"><h2>Tamanho do texto</h2></div>
        <Seg label="Tamanho do texto" value={s.fontScale} onChange={(v) => up({ fontScale: v })}
          options={[[1, 'A'], [1.1, 'A+'], [1.2, 'A++']] as const} />
        <div className="list" style={{ marginTop: 18 }}><Sw on={s.motion} set={(v) => up({ motion: v })} label="Animações" sub="Desligue para reduzir movimento" /></div>
      </>
    );
  } else if (secao === 'instalar') {
    title = 'Instalar o app';
    body = <>
      {installed
        ?<div className="card" style={{ marginTop: 18 }}><b>O Ritmo já está instalado</b><p className="sub">Você está usando o app pela tela inicial.</p></div>
        : <button type="button" className="btn primary" style={{ marginTop: 18 }} onClick={async () => {
            if (!canPromptInstall()) { toast('Este navegador não ofereceu a instalação. Siga os passos abaixo.'); return; }
            if (await promptInstall()) toast('Pronto. O Ritmo está na sua tela inicial.');
          }}><Icon n="smartphone" s={18} /> Instalar o Ritmo</button>}
      <div className="card" style={{ marginTop: 18 }}><b>iPhone</b><p className="sub">No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.</p></div>
      <div className="card"><b>Android</b><p className="sub">No Chrome, toque em ⋮ e depois em “Instalar app” ou “Adicionar à tela inicial”. Se o link abriu dentro de outro app (WhatsApp, Gmail), escolha antes “Abrir no Chrome”. Na aba anônima a opção não aparece.</p></div>
    </>;
  } else if (secao === 'ajuda') {
    title = 'Ajuda e apoio';
    body = (
      <>
        <div className="banner" style={{ margin: '14px 0' }}><Icon n="info" s={20} /><span>{COPY.analysis.notDiagnosis}</span></div>
        <div className="card"><b>Se você está em sofrimento</b><p className="sub" style={{ marginTop: 4 }}>{COPY.help.support}</p></div>
        <div style={{ height: 12 }} /><a className="btn warm" href="tel:188" style={{ textDecoration: 'none' }}><Icon n="phone" s={18} /> Ligar para 188</a>
      </>
    );
  } else if (secao === 'conta') {
    title = 'Conta';
    body = <AccountPanel />;
  } else body = <p className="sub">Seção não encontrada.</p>;

  return (
    <>
      <div className="hdr"><div className="row">{firstUse
        ? <><Link className="ib" href="/onboarding" aria-label="Voltar ao início" style={{ marginLeft: -10 }}><Icon n="left" s={24} /></Link><div className="eyebrow">Primeiro acesso</div></>
        : <><Link className="ib" href="/ajustes" aria-label="Voltar aos ajustes" style={{ marginLeft: -10 }}><Icon n="left" s={24} /></Link><div className="eyebrow">Ajustes</div></>}</div></div>
      <h1 className="title-lg">{title}</h1>
      {body}
    </>
  );
}

