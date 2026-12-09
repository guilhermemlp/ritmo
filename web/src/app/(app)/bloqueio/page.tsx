'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useUi } from '@/components/AppShell';
import { Icon } from '@/components/ui';
import { useSettings } from '@/lib/hooks';
import { verifyPin } from '@/lib/pin';

export default function BloqueioPage(): ReactNode {
  const router = useRouter();
  const { brand } = useUi();
  const { settings, ready } = useSettings();
  const [pin, setPin] = useState('');
  const [bad, setBad] = useState(false);
  if (!ready) return <div aria-busy="true" />;
  const hash = settings.privacy.pinHash;

  const unlock = (): void => { sessionStorage.setItem('ritmo-unlocked', '1'); router.replace('/hoje'); };
  const press = async (d: string): Promise<void> => {
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next); setBad(false);
    if (next.length === 4) {
      if (!hash || (await verifyPin(next, hash))) unlock();
      else { setBad(true); setTimeout(() => setPin(''), 400); }
    }
  };

  return (
    <div className="lock">
      <div className="brand" style={{ fontSize: '1.1rem' }}><i />{brand}</div>
      <div><h1 className="title">{hash ? 'Digite seu PIN' : 'Nenhum PIN definido'}</h1>
        <p className="sub" style={{ marginTop: 6 }}>{hash ? 'Seus dados ficam protegidos neste aparelho.' : 'Defina um PIN em Ajustes → PIN e modo discreto.'}</p></div>
      <div className={`dots ${bad ? 'shake' : ''}`} aria-live="polite">{[0, 1, 2, 3].map((i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}</div>
      {bad && <p className="muted" role="alert">PIN incorreto. Tente de novo.</p>}
      <div className="pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => <button key={n} aria-label={n} onClick={() => void press(n)}>{n}</button>)}
        <span className="nb" />
        <button aria-label="0" onClick={() => void press('0')}>0</button>
        <button className="nb" aria-label="Apagar" onClick={() => setPin(pin.slice(0, -1))}><Icon n="left" s={26} /></button>
      </div>
      {!hash && <button className="btn primary" style={{ maxWidth: 320 }} onClick={unlock}>Continuar</button>}
    </div>
  );
}
