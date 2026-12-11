'use client';
import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { scheduleReminders } from '@/lib/utils/platform';
import { buildDays } from '@/lib/calculations';
import { addDays, todayLocal } from '@/lib/dates';
import { DEFAULT_SETTINGS, db, getSettings, listCheckIns, listEpisodes, listPauses } from '@/lib/db';
import type { CheckIn, DateRange, DayRecord, Episode, Factor, LocalDate, Note, PauseRange, Settings } from '@/types';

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

/** Visão diária de um intervalo qualquer (Acompanhar). Mesma montagem de `useDays`. */
export function useDaysRange({ from, to }: DateRange): DayRecord[] | undefined {
  return useLiveQuery(async () => {
    const [c, e, p, s] = await Promise.all([listCheckIns({ from, to }), listEpisodes({ from, to }), listPauses(), getSettings()]);
    return buildDays(c, e, p, { from, to }, { medTargetTime: s.reminders.morning.time });
  }, [from, to]);
}

export function useEpisodesRange({ from, to }: DateRange): Episode[] | undefined {
  return useLiveQuery(() => listEpisodes({ from, to }), [from, to]);
}

/**
 * Check-ins e pausas de um intervalo, ao vivo: qualquer gravação, edição, exclusão ou sincronização
 * no banco recalcula as análises. `total` é quantos check-ins existem no aparelho (estado vazio).
 */
export function useCheckInsRange({ from, to }: DateRange): { checkIns: CheckIn[]; pauses: PauseRange[]; total: number } | undefined {
  return useLiveQuery(async () => {
    const [checkIns, pauses, total] = await Promise.all([listCheckIns({ from, to }), listPauses(), db().checkIns.count()]);
    return { checkIns, pauses, total };
  }, [from, to]);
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

/** Data do registro mais antigo (check-in, episódio ou nota); undefined se não houver nenhum. */
export function useEarliestDate(): LocalDate | null | undefined {
  return useLiveQuery(async () => {
    const d = db();
    const firsts = await Promise.all([d.checkIns.orderBy('date').first(), d.episodes.orderBy('date').first(), d.notes.orderBy('date').first()]);
    const dates = firsts.map((r) => r?.date).filter((x): x is LocalDate => !!x).sort();
    return dates[0] ?? null;
  }, []);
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
