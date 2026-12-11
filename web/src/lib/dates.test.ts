import { describe, expect, it } from 'vitest';
import { earlierToday } from './dates';

describe('earlierToday ("Mais cedo hoje" no registro de episódio)', () => {
  const at = (h: number, m = 0): Date => new Date(2026, 2, 10, h, m);

  it('à noite, usa 15:00', () => {
    expect(earlierToday(at(21))).toEqual(at(15));
  });

  it('de manhã, nunca fica no futuro e continua no mesmo dia', () => {
    for (const h of [0, 1, 3, 10, 14, 15]) {
      const now = at(h, 30);
      const r = earlierToday(now);
      expect(r.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(r.getDate()).toBe(10);
    }
  });

  it('fica antes de "Há 1 hora" quando o dia permite', () => {
    const now = at(10);
    expect(earlierToday(now).getTime()).toBeLessThan(now.getTime() - 60 * 60 * 1000);
  });
});
