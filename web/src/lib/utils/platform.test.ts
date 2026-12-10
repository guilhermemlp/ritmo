import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canPromptInstall, listenInstallPrompt, nextFireAt, promptInstall, reminderText, scheduleReminders } from './platform';
import type { Settings } from '@/types';

const at = (iso: string): Date => new Date(iso);
type Rem = Settings['reminders'];
const reminders = (over: Partial<Record<'morning' | 'midday' | 'evening', { enabled: boolean; time: string }>> = {}): Rem => ({
  morning: { enabled: false, time: '08:00' },
  midday: { enabled: false, time: '14:00' },
  evening: { enabled: false, time: '21:00' },
  ...over,
});

describe('nextFireAt', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('usa o mesmo dia quando o horário ainda não passou', async () => {
    vi.setSystemTime(at('2026-12-10T10:00:00'));
    expect(nextFireAt('21:00', new Date())).toEqual(at('2026-12-10T21:00:00'));
  });

  it('vai para o dia seguinte quando o horário já passou', async () => {
    vi.setSystemTime(at('2026-12-10T22:00:00'));
    expect(nextFireAt('08:00', new Date())).toEqual(at('2026-12-11T08:00:00'));
  });

  it('no instante exato, agenda para o dia seguinte (estritamente depois de now)', async () => {
    vi.setSystemTime(at('2026-12-10T08:00:00'));
    expect(nextFireAt('08:00', new Date())).toEqual(at('2026-12-11T08:00:00'));
  });
});

describe('reminderText', () => {
  it('no modo normal, cada slot tem seu aviso', async () => {
    expect(reminderText('evening', false)).toBe('Hora do check-in da noite.');
    expect(reminderText('morning', false)).toBe('Hora do check-in da manhã.');
  });

  it('no modo discreto, o aviso é sempre neutro', async () => {
    for (const s of ['morning', 'midday', 'evening'] as const) {
      expect(reminderText(s, true)).toBe('Você tem um lembrete.');
    }
  });
});

describe('scheduleReminders', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(at('2026-12-10T20:59:00')); });
  afterEach(() => { vi.useRealTimers(); });

  it('só agenda slots ativos e dispara no horário', async () => {
    const show = vi.fn();
    scheduleReminders({ reminders: reminders({ evening: { enabled: true, time: '21:00' } }), privacy: { discreet: false, autoLockMin: 1 } }, { show });
    await vi.advanceTimersByTimeAsync(59_999);
    expect(show).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(show).toHaveBeenCalledWith('Ritmo', 'Hora do check-in da noite.');
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('reagenda para o dia seguinte depois de disparar', async () => {
    const show = vi.fn();
    scheduleReminders({ reminders: reminders({ evening: { enabled: true, time: '21:00' } }), privacy: { discreet: false, autoLockMin: 1 } }, { show });
    await vi.advanceTimersByTimeAsync(60_000);
    await vi.advanceTimersByTimeAsync(24 * 3600_000);
    expect(show).toHaveBeenCalledTimes(2);
  });

  it('no modo discreto, usa o texto neutro', async () => {
    const show = vi.fn();
    scheduleReminders({ reminders: reminders({ evening: { enabled: true, time: '21:00' } }), privacy: { discreet: true, autoLockMin: 1 } }, { show });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(show).toHaveBeenCalledWith('Ritmo', 'Você tem um lembrete.');
  });

  it('em dia de pausa não mostra, mas continua agendado', async () => {
    const show = vi.fn();
    const isPaused = vi.fn(() => true);
    scheduleReminders({ reminders: reminders({ evening: { enabled: true, time: '21:00' } }), privacy: { discreet: false, autoLockMin: 1 } }, { show, isPaused });
    await vi.advanceTimersByTimeAsync(60_000);
        expect(isPaused).toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
    isPaused.mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(24 * 3600_000);
        expect(show).toHaveBeenCalledTimes(1);
  });

  it('cancelar impede qualquer disparo', async () => {
    const show = vi.fn();
    const stop = scheduleReminders({ reminders: reminders({ evening: { enabled: true, time: '21:00' } }), privacy: { discreet: false, autoLockMin: 1 } }, { show });
    stop();
    await vi.advanceTimersByTimeAsync(48 * 3600_000);
    expect(show).not.toHaveBeenCalled();
  });
});

describe('convite de instalação', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  const invite = () => Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(async () => {}),
    userChoice: Promise.resolve({ outcome: 'accepted' as const }),
  });

  it('guarda o convite sem esconder o aviso do Chrome e o usa uma vez só', async () => {
    vi.stubGlobal('window', new EventTarget());
    const stop = listenInstallPrompt();
    expect(canPromptInstall()).toBe(false);

    const ev = invite();
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(canPromptInstall()).toBe(true);

    await expect(promptInstall()).resolves.toBe(true);
    expect(ev.prompt).toHaveBeenCalledOnce();
    expect(canPromptInstall()).toBe(false);
    await expect(promptInstall()).resolves.toBe(false);
    stop();
  });

  it('usa o convite capturado antes do React montar (script do <head>)', async () => {
    const ev = invite();
    vi.stubGlobal('window', Object.assign(new EventTarget(), { __ritmoInstall: ev }));
    const stop = listenInstallPrompt();
    expect(canPromptInstall()).toBe(true);
    await expect(promptInstall()).resolves.toBe(true);
    expect(ev.prompt).toHaveBeenCalledOnce();
    stop();
  });

  it('esquece o convite quando o app é instalado por outro caminho', () => {
    vi.stubGlobal('window', new EventTarget());
    const stop = listenInstallPrompt();
    window.dispatchEvent(invite());
    window.dispatchEvent(new Event('appinstalled'));
    expect(canPromptInstall()).toBe(false);
    stop();
  });
});
