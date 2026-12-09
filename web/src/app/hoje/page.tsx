'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { COPY } from '@/lib/copy/pt-BR';
import { todayLocal } from '@/lib/dates';
import { db, persistStorage } from '@/lib/db';
import type { Slot } from '@/types';

const slotFor = (h: number): Slot => (h < 12 ? 'morning' : h >= 18 ? 'evening' : 'midday');
const greeting = (h: number): string =>
  h < 5 ? COPY.greet.night : h < 12 ? COPY.greet.morning : h < 18 ? COPY.greet.afternoon : COPY.greet.evening;
const LABEL: Record<Slot, string> = {
  morning: COPY.home.checkInMorning, midday: COPY.home.checkInMidday, evening: COPY.home.checkInEvening,
};

export default function HojePage(): ReactNode {
  const today = todayLocal();
  const [hour, setHour] = useState<number | null>(null);
  useEffect(() => {
    setHour(new Date().getHours());
    void persistStorage();
  }, []);
  const checkIns = useLiveQuery(() => db().checkIns.where('date').equals(today).toArray(), [today]);
  if (hour === null || checkIns === undefined) return <main className="wrap" aria-busy="true" />;

  const next = slotFor(hour);
  const current = checkIns.find((c) => c.slot === next);
  const done = current?.status === 'complete';
  const draft = current?.status === 'draft';
  const doneCount = checkIns.filter((c) => c.status === 'complete').length;

  return (
    <main className="wrap">
      <p className="eyebrow">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <h1 className="title-lg" style={{ margin: '6px 0 20px' }}>{greeting(hour)}</h1>

      <section className="card" aria-label="Resumo do dia" style={{ marginBottom: 12 }}>
        <p className="eyebrow">Hoje</p>
        <p style={{ font: '500 2.1rem var(--serif)', margin: '6px 0 2px' }}>{doneCount}<span className="muted">/3</span></p>
        <p className="muted">registros concluídos</p>
      </section>

      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <p className="eyebrow">{done ? 'Feito' : draft ? 'Rascunho' : 'Próximo'}</p>
          {!done && <span className="badge">{next === 'midday' ? 'opcional' : 'cerca de 1 min'}</span>}
        </div>
        <h2 style={{ font: '500 1.7rem var(--serif)', margin: '8px 0 4px' }}>{LABEL[next]}</h2>
        <p className="sub">{done ? COPY.home.done : draft ? COPY.home.draft : COPY.checkIn.subtitle}</p>
      </section>

      <Link className="btn primary" href={`/check-in?slot=${next}`} style={{ marginTop: 12 }}>
        {done ? 'Ajustar registro' : draft ? COPY.home.continue : COPY.home.start}
      </Link>
      <p className="muted" style={{ marginTop: 16 }}>{COPY.privacy.local}</p>
    </main>
  );
}
