'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useUi } from '@/components/AppShell';
import { Dial, Icon } from '@/components/ui';
import { COPY } from '@/lib/copy/pt-BR';
import { updateSettings } from '@/lib/db';
import { loadSampleData } from '@/lib/sample';
import { cloudConfigured } from '@/lib/sync/account';
import { useSyncStatus } from '@/lib/sync/useSync';

const CARDS = [
  { t: 'Um minuto por dia', d: 'Registros curtos, de um toque. Sem textos longos e sem cobrança.' },
  { t: 'Veja seu próprio ritmo', d: 'Sono, energia e humor andam juntos ou se separam. O padrão aparece com o tempo.' },
  { t: 'Os momentos difíceis também contam', d: 'Um botão sempre à mão registra um episódio em segundos, sem julgamento. Com o tempo, você entende o que vem antes.' },
  { t: 'Tudo fica com você', d: 'Seus dados ficam só neste aparelho. Você exporta, compartilha com quem quiser ou apaga tudo.' },
];

function Art({ n }: { n: number }): ReactNode {
  if (n === 0) return <Dial size={240} bed={23.5} wake={7} marks={[{ h: 8, done: true }, { h: 13, done: true }, { h: 21.5, done: false }]} now={15} label="Exemplo do anel de 24 horas" />;
  if (n === 1) return (
    <svg viewBox="0 0 300 220" width="100%" style={{ maxWidth: 300 }} aria-hidden="true">
      <path d="M20 120 C60 40,90 60,120 100 S190 170,220 90 S270 50,285 70" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
      <path d="M20 140 C60 90,100 110,130 120 S190 150,225 120 S265 100,285 110" fill="none" stroke="var(--sun)" strokeWidth="4" strokeDasharray="2 9" strokeLinecap="round" />
      <path d="M20 160 C70 150,100 170,140 150 S210 100,285 150" fill="none" stroke="var(--night)" strokeWidth="4" strokeLinecap="round" opacity=".6" />
    </svg>
  );
  if (n === 2) return (
    <svg viewBox="0 0 300 220" width="100%" style={{ maxWidth: 300 }} aria-hidden="true">
      <circle cx="150" cy="110" r="80" fill="var(--sand-soft)" /><circle cx="150" cy="110" r="52" fill="none" stroke="var(--sand)" strokeWidth="3" strokeDasharray="3 8" strokeLinecap="round" />
      <circle cx="150" cy="110" r="24" fill="var(--sand)" /><path d="M138 110l9 9 17-19" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  return <svg viewBox="0 0 300 220" width="100%" style={{ maxWidth: 300 }} aria-hidden="true"><circle cx="150" cy="110" r="88" fill="var(--accent-soft)" /><circle cx="150" cy="110" r="62" fill="var(--accent-soft2)" /><g transform="translate(118,78) scale(2.7)" fill="none" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="3" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></g></svg>;
}

export default function OnboardingPage(): ReactNode {
  const router = useRouter();
  const { brand } = useUi();
  const [step, setStep] = useState(0); // 0-3 introdução · 4 privacidade · 5 ajuste
  const [mode, setMode] = useState<'essential' | 'complete'>('essential');
  const [med, setMed] = useState(true);
  const [discreet, setDiscreet] = useState(false);
  const [sample, setSample] = useState(false);
  const [busy, setBusy] = useState(false);
  const accountOn = !!useSyncStatus().config?.enabled;
  // Volta da entrada na conta (conta nova): segue da privacidade.
  useEffect(() => { if (new URLSearchParams(window.location.search).get('etapa') === 'privacidade') setStep(4); }, []);

  const finish = async (): Promise<void> => {
    setBusy(true);
    if (sample && !accountOn) await loadSampleData();
    await updateSettings({
      onboardingDone: true, consentAt: new Date().toISOString(), mode, usesMedication: med,
      privacy: { discreet },
    });
    router.replace('/hoje');
  };
  const sw = (on: boolean, set: (v: boolean) => void, label: string): ReactNode => (
    <div className="li"><span className="grow">{label}</span><button className="sw" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} /></div>
  );

  if (step < 4) {
    const c = CARDS[step]!;
    const d = step === 3 && cloudConfigured()
      ? 'Seus dados ficam neste aparelho. Se quiser, crie uma conta para mantê-los salvos e vê-los em outros aparelhos. Você exporta, compartilha com quem quiser ou apaga tudo.'
      : c.d;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100dvh - 110px)' }}>
        <div className="hdr"><div className="brand"><i />{brand}</div><button className="link" onClick={() => setStep(4)}>Pular</button></div>
        <div className="hero-art" style={{ flex: 1, alignContent: 'center' }}><Art n={step} /></div>
        <div className="segs" style={{ marginBottom: 22 }}>{[0, 1, 2, 3].map((i) => <i key={i} className={i <= step ? 'dn' : ''}><b /></i>)}</div>
        <h1 className="title-lg" style={{ textWrap: 'balance' }}>{c.t}</h1>
        <p className="sub" style={{ margin: '12px 0 24px' }}>{d}</p>
        <button className="btn primary" onClick={() => setStep(step + 1)}>{step < 3 ? 'Continuar' : 'Começar'}</button>
        {cloudConfigured() && !accountOn && <Link className="btn" href="/ajustes/conta" style={{ marginTop: 8 }}>Já tenho conta: entrar</Link>}
      </div>
    );
  }

  if (step === 4) return (
    <>
      <div className="hdr"><button className="ib" aria-label="Voltar" onClick={() => setStep(3)} style={{ marginLeft: -10 }}><Icon n="left" s={24} /></button></div>
      <h1 className="title-lg">Seus dados, só seus</h1>
      <div style={{ margin: '12px 0 18px' }}>
        {(cloudConfigured()
          ? [['smartphone', 'Ficam no aparelho', 'Sem conta, nada sai daqui.'], ['cloud', 'Conta opcional', 'Se você criar uma, seus registros ficam guardados nela, protegidos por e-mail e senha, só para você.'], ['eyeoff', 'Sem rastreadores', 'Nenhum terceiro recebe suas respostas.'], ['download', 'Você decide', 'Exporte, compartilhe com seu profissional ou apague quando quiser.']]
          : [['smartphone', 'Ficam no aparelho', 'Nada é enviado para a internet.'], ['eyeoff', 'Sem conta, sem rastreadores', 'Nenhum terceiro recebe suas respostas.'], ['download', 'Você decide', 'Exporte, compartilhe com seu profissional ou apague quando quiser.']]
        ).map(([i, t, d]) => (
          <div key={t} className="row" style={{ alignItems: 'flex-start', padding: '14px 0', borderBottom: '1px solid var(--line)' }}>
            <span className="li" style={{ padding: 0, minHeight: 0, width: 'auto', border: 0 }}><span className="bub"><Icon n={i!} s={20} /></span></span><div><b>{t}</b><div className="sub">{d}</div></div>
          </div>
        ))}
      </div>
      <div className="banner"><Icon n="info" s={20} /><span>{COPY.analysis.notDiagnosis}</span></div>
      <div style={{ height: 20 }} /><button className="btn primary" onClick={() => setStep(5)}>Entendi e concordo</button>
    </>
  );

  return (
    <>
      <div className="hdr"><button className="ib" aria-label="Voltar" onClick={() => setStep(4)} style={{ marginLeft: -10 }}><Icon n="left" s={24} /></button></div>
      <h1 className="title-lg">Como você prefere registrar?</h1>
      <p className="sub" style={{ margin: '8px 0 16px' }}>Dá para mudar a qualquer momento.</p>
      <div className="opts">
        {([['essential', 'Essencial', 'Humor, energia, sono e o que importa para o dia.', 'até 90 s'], ['complete', 'Completo', 'Inclui ansiedade, cafeína, exercício e despertares noturnos.', 'até 2 min']] as const).map(([k, t, d, tm]) => (
          <button key={k} className={`opt ${mode === k ? 'sel' : ''}`} aria-pressed={mode === k} onClick={() => setMode(k)} style={{ minHeight: 0, padding: '16px 18px', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
            <span className="row between" style={{ width: '100%' }}><b>{t}</b><span className={`badge ${k === 'complete' ? 'n' : ''}`}>{tm}</span></span>
            <span className="sub" style={{ fontWeight: 400, fontSize: '.88rem' }}>{d}</span>
          </button>
        ))}
      </div>
      <div className="sec"><h2>Rotina</h2></div>
      <div className="list">
        {sw(med, setMed, 'Uso medicação')}
        {sw(discreet, setDiscreet, 'Modo discreto (nome e avisos neutros)')}
      </div>
      {!accountOn && (<>
      <div className="sec"><h2>Para explorar</h2></div>
      <div className="list">{sw(sample, setSample, 'Começar com dados de exemplo')}</div>
      <p className="note" style={{ marginTop: 8 }}>Dados 100% fictícios, só para ver as telas de análise. Dá para apagar em Ajustes → Dados.</p>
      </>)}
      <div style={{ height: 22 }} />
      <button className="btn primary" disabled={busy} onClick={() => void finish()}>{busy ? 'Preparando…' : `Ir para o ${brand}`}</button>
    </>
  );
}
