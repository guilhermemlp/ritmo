'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useUi } from '@/components/AppShell';
import { Icon, Seg, download } from '@/components/ui';
import { COPY } from '@/lib/copy/pt-BR';
import { addDays, todayLocal } from '@/lib/dates';
import { addFactor, createBackup, db, exportCsv, persistStorage, restoreBackup, toggleFactor, updateSettings, wipeAll } from '@/lib/db';
import { useFactors, useSettings } from '@/lib/hooks';
import { hashPin } from '@/lib/pin';
import { canPromptInstall, isInstalled, promptInstall, requestNotificationPermission } from '@/lib/utils/platform';
import { loadSampleData } from '@/lib/sample';
import { useSyncStatus } from '@/lib/sync/useSync';
import { SyncPanel } from '@/components/SyncPanel';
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
  const { settings: s } = useSettings();
  const { toast, brand } = useUi();
  const factors = useFactors();
  const [txt, setTxt] = useState('');
  // Só existe no navegador: ler depois de montar evita diferença entre o HTML do servidor e o do aparelho.
  const [installed, setInstalled] = useState(false);
  useEffect(() => { setInstalled(isInstalled()); }, []);
  const [txt2, setTxt2] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const syncOn = !!useSyncStatus().config?.enabled;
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
        <p className="note" style={{ marginTop: 12 }}>Instalar o app na tela inicial deixa os lembretes mais confiáveis. Com o modo discreto, o texto do aviso é neutro: “{COPY.privacy.reminderNeutral}”.</p>
      </>
    );
  } else if (secao === 'fatores') {
    title = 'Meus fatores';
    const grp = (kind: FactorKind, t: string): ReactNode => (
      <>
        <div className="sec"><h2>{t}</h2></div>
        <div className="list">{(factors ?? []).filter((f) => f.kind === kind).map((f) => <div className="li" key={f.id}><span className="grow">{f.label}</span><button className="sw" role="switch" aria-checked={f.active} aria-label={f.label} onClick={() => void toggleFactor(f.id)} /></div>)}</div>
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
    title = 'PIN e modo discreto';
    body = (
      <>
        <div className="list" style={{ marginTop: 18 }}><Sw on={s.privacy.discreet} set={(v) => up({ privacy: { ...s.privacy, discreet: v } })} label="Modo discreto" sub="Nome e avisos neutros" /></div>
        <div className="sec"><h2>PIN de 4 dígitos</h2></div>
        {s.privacy.pinHash ? (
          <button className="btn danger" onClick={() => { up({ privacy: { discreet: s.privacy.discreet, autoLockMin: s.privacy.autoLockMin } }); toast('PIN removido.'); }}>Remover PIN</button>
        ) : (
          <div className="row"><Field label="Novo PIN" placeholder="4 dígitos" value={pin} onChange={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))} />
            <button className="btn sm" disabled={pin.length !== 4} onClick={async () => { up({ privacy: { ...s.privacy, pinHash: await hashPin(pin) } }); setPin(''); toast('PIN definido.'); }}>Definir</button></div>
        )}
        <div className="sec"><h2>Como aparece um aviso</h2></div>
        <div className="notif"><span className="ap" style={{ background: s.privacy.discreet ? '#586870' : 'var(--accent)' }}><Icon n={s.privacy.discreet ? 'list' : 'sun'} s={20} /></span><div><b>{brand}</b><div className="sub">{s.privacy.discreet ? COPY.privacy.reminderNeutral : 'Hora do check-in da noite.'}</div></div></div>
        <div className="sec"><h2>Bloqueio automático</h2></div>
        <Seg label="Bloqueio automático" value={s.privacy.autoLockMin} onChange={(m) => up({ privacy: { ...s.privacy, autoLockMin: m } })}
          options={[[0, 'Imediato'], [1, '1 min'], [5, '5 min']] as const} />
        <div style={{ height: 16 }} /><Link className="btn" href="/bloqueio" onClick={() => sessionStorage.removeItem('ritmo-unlocked')}><Icon n="lock" s={18} /> Bloquear agora</Link>
      </>
    );
  } else if (secao === 'dados') {
    title = 'Dados e backup';
    const range = { from: addDays(todayLocal(), -364), to: todayLocal() };
    body = (
      <>
        <div className="banner" style={{ margin: '14px 0' }}><Icon n="shield" s={20} /><span>{syncOn ? 'Seus dados ficam neste aparelho e numa cópia cifrada na nuvem.' : 'Seus dados ficam só neste aparelho.'} Armazenamento protegido contra limpeza: <b>{persisted === null ? 'verificar abaixo' : persisted ? 'ativo' : 'não concedido'}</b>.</span></div>
        <button className="btn" onClick={async () => setPersisted(await persistStorage())}>Verificar armazenamento protegido</button>
        <button className="btn" onClick={async () => { download(await exportCsv(range), `ritmo_${range.to}.csv`); toast('CSV exportado.'); }}><Icon n="download" s={18} /> Exportar CSV</button>
        <button className="btn" onClick={async () => { download(await createBackup(), `ritmo-backup_${todayLocal()}.json`); toast('Backup gerado.'); }}><Icon n="download" s={18} /> Fazer backup (JSON)</button>
        <label className="btn" style={{ cursor: 'pointer' }}><Icon n="upload" s={18} /> Restaurar backup
          <input type="file" accept="application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const r = await restoreBackup(await f.text()); toast(`Restaurado: ${r.checkIns} check-ins, ${r.episodes} episódios, ${r.notes} notas.`); } catch (err) { toast((err as Error).message); } }} /></label>
        <div className="sec"><h2>Para explorar</h2></div>
        <button className="btn" onClick={async () => { await loadSampleData(); toast('Dados de exemplo carregados (fictícios).'); router.push('/hoje'); }}>Carregar dados de exemplo</button>
        <p className="note" style={{ marginTop: 8 }}>Substitui os dados atuais por 60 dias fictícios, só para ver as telas de análise.{syncOn ? ' Desliga a sincronização neste aparelho; a nuvem não muda.' : ''}</p>
        <div className="sec"><h2>Apagar tudo</h2></div>
        {syncOn && <p className="note" style={{ margin: '0 0 8px' }}>Apaga só neste aparelho e desliga a sincronização aqui. Para apagar a cópia na nuvem, use Ajustes → Sincronização.</p>}
        <div className="row"><Field label="Digite APAGAR para confirmar" placeholder="Digite APAGAR" value={confirm} onChange={setConfirm} />
          <button className="btn danger sm" disabled={confirm !== 'APAGAR'} onClick={async () => { await wipeAll(); sessionStorage.removeItem('ritmo-unlocked'); setConfirm(''); toast('Tudo foi apagado.'); router.replace('/onboarding'); }}><Icon n="trash" s={18} /> Apagar</button></div>
        <span hidden>{String(db)}</span>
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
  } else if (secao === 'sincronizar') {
    title = 'Sincronização';
    body = <SyncPanel />;
  } else if (secao === 'medir') {
    // Seção sem link no menu (abrir /ajustes/medir): mede o custo da chave do sync neste aparelho.
    title = 'Medir este aparelho';
    body = <KdfBench />;
  } else body = <p className="sub">Seção não encontrada.</p>;

  return (
    <>
      <div className="hdr"><div className="row"><Link className="ib" href="/ajustes" aria-label="Voltar aos ajustes" style={{ marginLeft: -10 }}><Icon n="left" s={24} /></Link><div className="eyebrow">Ajustes</div></div></div>
      <h1 className="title-lg">{title}</h1>
      {body}
    </>
  );
}

/**
 * Mede quanto o aparelho leva para gerar a chave do sync (PBKDF2, docs/backend-contracts.md §2).
 * Usa uma frase de teste e um sal aleatório; nada é salvo nem enviado.
 */
function KdfBench(): ReactNode {
  const [runs, setRuns] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const measure = async (): Promise<void> => {
    setBusy(true); setRuns([]);
    const { KDF_ITERATIONS, deriveSyncKeys, newSalt } = await import('@/lib/sync/crypto');
    const out: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      await deriveSyncKeys('frase de teste do aparelho', newSalt(), KDF_ITERATIONS);
      out.push(Math.round(performance.now() - t0));
      setRuns([...out]);
    }
    setBusy(false);
  };
  const median = runs.length === 3 ? [...runs].sort((a, b) => a - b)[1]! : undefined;
  return (
    <>
      <p className="sub" style={{ margin: '10px 0 16px' }}>Mede o tempo para gerar a chave da sincronização (600 mil iterações), três vezes. Nada é salvo nem enviado.</p>
      <button type="button" className="btn primary" disabled={busy} onClick={() => { void measure(); }}>{busy ? 'Medindo…' : 'Medir'}</button>
      {runs.length > 0 && (
        <div className="card" style={{ marginTop: 16 }} aria-live="polite">
          {runs.map((ms, i) => <div key={i} className="kv"><span>Rodada {i + 1}</span><b>{ms} ms</b></div>)}
          {median !== undefined && <div className="kv"><span>Mediana</span><b>{median} ms</b></div>}
        </div>
      )}
    </>
  );
}
