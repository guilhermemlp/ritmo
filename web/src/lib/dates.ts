import type { DateRange, LocalDate, TimeOfDay } from '@/types';

const pad = (n: number): string => String(n).padStart(2, '0');

/** Data local "YYYY-MM-DD" (nunca UTC). */
export function toLocalDate(d: Date): LocalDate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayLocal(now: Date = new Date()): LocalDate {
  return toLocalDate(now);
}

/** Meia-noite local da data informada. */
export function parseLocal(date: LocalDate): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function addDays(date: LocalDate, n: number): LocalDate {
  const d = parseLocal(date);
  d.setDate(d.getDate() + n);
  return toLocalDate(d);
}

/** Todas as datas do intervalo, inclusive. */
export function datesInRange({ from, to }: DateRange): LocalDate[] {
  const out: LocalDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function timeToMinutes(t: TimeOfDay): number {
  const [h, m] = t.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToTime(min: number): TimeOfDay {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/**
 * "Mais cedo hoje" no registro de episódio: 15:00 se já passou há mais de 1 hora; senão,
 * 2 horas atrás, sem voltar para ontem. Nunca no futuro.
 */
export function earlierToday(now: Date = new Date()): Date {
  const hour = 60 * 60 * 1000;
  const three = new Date(now); three.setHours(15, 0, 0, 0);
  if (now.getTime() - three.getTime() > hour) return three;
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
  return new Date(Math.max(midnight.getTime(), now.getTime() - 2 * hour));
}

/** Hora de dormir em minutos: antes do meio-dia conta +24 h (00:30 vira 24:30 = 1470). */
export function bedtimeAdjusted(bed: TimeOfDay): number {
  const m = timeToMinutes(bed);
  return m < 12 * 60 ? m + 1440 : m;
}

/** Duração do sono em horas, tratando a virada da meia-noite. */
export function sleepDurationHours(bed: TimeOfDay, wake: TimeOfDay): number {
  const b = timeToMinutes(bed);
  const w = timeToMinutes(wake);
  return ((((w - b) % 1440) + 1440) % 1440) / 60;
}
