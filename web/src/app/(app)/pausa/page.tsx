'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Icon, ICONS } from '@/components/ui';
import { useUi } from '@/components/AppShell';
import { addDays, todayLocal } from '@/lib/dates';
import { startPause } from '@/lib/db';

export default function PausaPage(): ReactNode {
  const router = useRouter();
  const { toast } = useUi();
  const go = async (days: number | null): Promise<void> => {
    const today = todayLocal();
    await startPause(today, days === null ? undefined : addDays(today, days - 1));
    toast('Pausa ativada. Sem cobranças.');
    router.push('/hoje');
  };
  return (
    <>
      <div className="hdr"><Link className="ib" href="/hoje" aria-label="Voltar" style={{ marginLeft: -10 }}><Icon n="left" s={24} /></Link></div>
      <div className="done" style={{ flex: 0, margin: '30px 0 28px' }}>
        <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="46" fill="var(--night-soft)" /><g transform="translate(24,24) scale(2)" fill="none" stroke="var(--night)" strokeWidth="1.6" strokeLinecap="round" dangerouslySetInnerHTML={{ __html: ICONS.moon ?? '' }} /></svg>
        <div><h1 className="title-lg">Uma pausa<br />está ok</h1><p className="sub" style={{ marginTop: 10 }}>Os lembretes ficam em silêncio e esses dias não entram nas médias. Um dia de pausa não conta contra você.</p></div>
      </div>
      <div style={{ maxWidth: 460, margin: '0 auto' }}>
        <button className="btn primary" onClick={() => void go(1)}>Pausar hoje</button>
        <button className="btn" onClick={() => void go(2)}>Até amanhã</button>
        <button className="btn" onClick={() => void go(3)}>Alguns dias</button>
        <button className="btn" onClick={() => void go(null)}>Sem data para voltar</button>
        <Link className="btn ghost" href="/hoje">Voltar ao Ritmo</Link>
      </div>
    </>
  );
}
