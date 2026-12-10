'use client';
import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { scheduleReminders } from '@/lib/utils/platform';
import { buildDays } from '@/lib/calculations';
import { addDays, todayLocal } from '@/lib/dates';
import { DEFAULT_SETTINGS, db, getSettings, listCheckIns, listEpisodes, listPauses } from '@/lib/db';
import type { DayRecord, Episode, Factor, Note, Settings } from '@/types';

/** Configurações ao vivo; enquanto carrega, usa os padrões. */
export function useSettings(): { settings: Settings; ready: boolean } {
  const s = useLiveQuery(() => getSettings(), []);
  return { settings: s ?? DEFAULT_SETTINGS, ready: s !== undefined };
}

/** Visão diária dos últimos `n` dias (inclui hoje), recalculada quando o banco muda. */
export function useDays(n: number): DayRecord[] | undefined {
  return useLiveQuery(async () => {
    const to = todayLocal();
    const from = addDays(to, -(n - 1));
    const [c, e, p, s] = await Promise.all([listCheckIns({ from, to }), listEpisodes({ from, to }), listPauses(), getSettings()]);
    return buildDays(c, e, p, { from, to }, { medTargetTime: s.reminders.morning.time });
  }, [n]);
}

export function useEpisodes(n: number): Episode[] | undefined {
  return useLiveQuery(() => listEpisodes({ from: addDays(todayLocal(), -(n - 1)), to: todayLocal() }), [n]);
}

export function useNotes(): Note[] | undefined {
  return useLiveQuery(() => db().notes.toArray(), []);
}

export function useFactors(): Factor[] | undefined {
  return useLiveQuery(() => db().factors.toArray(), []);
}

/** Quantos registros existem (para decidir o que mostrar no primeiro uso). */
export function useCounts(): { checkIns: number; episodes: number } | undefined {
  return useLiveQuery(async () => ({ checkIns: await db().checkIns.count(), episodes: await db().episodes.count() }), []);
}

/** Agenda os lembretes enquanto o app estiver aberto; reagenda quando horários, modo discreto ou pausa mudam. */
export function useReminders(settings: Settings, ready: boolean): void {
  const key = JSON.stringify([settings.reminders, settings.privacy.discreet]);
  useEffect(() => {
    if (!ready) return;
    const isPaused = async (): Promise<boolean> => {
      const today = todayLocal();
      return (await listPauses()).some((p) => p.startDate <= today && (!p.endDate || p.endDate >= today));
    };
    return scheduleReminders(settings, { isPaused });
    // `key` cobre as mudanças relevantes; `settings` completo não precisa disparar novo agendamento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);
}
