/**
 * Plataforma (docs/contracts.md §7): permissão de notificação, instalação PWA e lembretes locais.
 * Best effort: sem servidor de push, o lembrete dispara enquanto o app está aberto (ou em segundo plano).
 * Instalar o app deixa os avisos mais confiáveis. Nada sai do aparelho.
 */
import { COPY } from '@/lib/copy/pt-BR';
import type { Settings, Slot, TimeOfDay } from '@/types';

export type NotifyPermission = 'granted' | 'denied' | 'default' | 'unsupported';

const MS_DAY = 86_400_000;

/* --------------------------------- horários -------------------------------- */

/** Próximo instante estritamente depois de `now` em que o relógio marca `time` (HH:mm, local). */
export function nextFireAt(time: TimeOfDay, now: Date): Date {
  const [h, m] = time.split(':').map(Number);
  const at = new Date(now);
  at.setHours(h ?? 0, m ?? 0, 0, 0);
  if (at.getTime() <= now.getTime()) at.setTime(at.getTime() + MS_DAY);
  // Ajuste de horário de verão: se o dia pulou ou repetiu uma hora, o relógio local decide.
  at.setHours(h ?? 0, m ?? 0, 0, 0);
  if (at.getTime() <= now.getTime()) at.setTime(at.getTime() + MS_DAY);
  return at;
}

/** Texto do aviso. Com modo discreto, sempre neutro (sem nome do slot). */
export function reminderText(slot: Slot, discreet: boolean): string {
  if (discreet) return COPY.privacy.reminderNeutral;
  return COPY.reminder[slot];
}

/* ------------------------------- permissões ------------------------------- */

export function notificationPermission(): NotifyPermission {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

/** Pede permissão só quando o usuário ativa o primeiro lembrete. */
export async function requestNotificationPermission(): Promise<NotifyPermission> {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    // Safari antigo usa callback e pode lançar; tratamos como negado.
    return 'denied';
  }
}

/* ------------------------------- instalação ------------------------------- */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
/**
 * O convite fica em `window.__ritmoInstall`. O Chrome o dispara uma vez por carregamento, às vezes
 * antes de o React montar: por isso o layout tem um script no <head> que já o guarda ali.
 */
type InstallWindow = Window & { __ritmoInstall?: InstallPromptEvent | null };
const win = (): InstallWindow | undefined => (typeof window === 'undefined' ? undefined : (window as InstallWindow));

/** Script inline do <head> (layout raiz): guarda o convite antes de qualquer JS do app. */
export const INSTALL_CAPTURE_SCRIPT =
  "addEventListener('beforeinstallprompt',function(e){window.__ritmoInstall=e});" +
  "addEventListener('appinstalled',function(){window.__ritmoInstall=null});";

/**
 * Chamado uma vez no carregamento: continua guardando o convite (caso o script do <head> não tenha rodado).
 * Não chama preventDefault: o aviso de instalação do próprio Chrome continua aparecendo.
 */
export function listenInstallPrompt(): () => void {
  const w = win();
  if (!w) return () => {};
  const onPrompt = (e: Event): void => { w.__ritmoInstall = e as InstallPromptEvent; };
  const onInstalled = (): void => { w.__ritmoInstall = null; };
  w.addEventListener('beforeinstallprompt', onPrompt);
  w.addEventListener('appinstalled', onInstalled);
  return () => { w.removeEventListener('beforeinstallprompt', onPrompt); w.removeEventListener('appinstalled', onInstalled); };
}

/** Já está instalado como app (tela inicial ou janela própria). */
export function isInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  return standalone || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** O navegador já ofereceu a instalação (Chrome/Edge no Android e no computador). */
export function canPromptInstall(): boolean {
  return Boolean(win()?.__ritmoInstall);
}

/** Mostra o convite de instalação, se o navegador já ofereceu um. Devolve se foi aceito. */
export async function promptInstall(): Promise<boolean> {
  const w = win();
  const ev = w?.__ritmoInstall;
  if (!w || !ev) return false;
  w.__ritmoInstall = null;
  await ev.prompt();
  const { outcome } = await ev.userChoice;
  return outcome === 'accepted';
}

/* -------------------------------- lembretes ------------------------------- */

export interface ScheduleOptions {
  now?: () => Date;
  /** Dia de folga ativo: o aviso é pulado e a próxima vez é agendada normalmente. */
  isPaused?: () => boolean | Promise<boolean>;
  /** Como o aviso aparece. Padrão: Notification via service worker, se houver; senão `new Notification`. */
  show?: (title: string, body: string) => void;
}

/**
 * Agenda os lembretes ativos. Cada um dispara no horário e se reagenda para o dia seguinte.
 * Devolve a função que cancela tudo (usada quando as configurações mudam ou o app fecha).
 */
export function scheduleReminders(settings: Pick<Settings, 'reminders' | 'privacy'>, opts: ScheduleOptions = {}): () => void {
  const now = opts.now ?? (() => new Date());
  const show = opts.show ?? defaultShow;
  const timers = new Map<Slot, ReturnType<typeof setTimeout>>();
  let cancelled = false;

  const arm = (slot: Slot, time: TimeOfDay): void => {
    const delay = nextFireAt(time, now()).getTime() - now().getTime();
    timers.set(slot, setTimeout(() => {
      if (cancelled) return;
      void Promise.resolve(opts.isPaused?.() ?? false).then((paused) => {
        // Modo discreto: o título do aviso também é neutro (o mesmo nome que o app mostra).
        if (!paused) show(settings.privacy.discreet ? COPY.app.discreetName : COPY.app.name, reminderText(slot, settings.privacy.discreet));
      }).finally(() => { if (!cancelled) arm(slot, time); });
    }, delay));
  };

  for (const slot of ['morning', 'midday', 'evening'] as Slot[]) {
    const r = settings.reminders[slot];
    if (r.enabled) arm(slot, r.time);
  }

  return () => {
    cancelled = true;
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
  };
}

function defaultShow(title: string, body: string): void {
  if (notificationPermission() !== 'granted') return;
  // Prefere o service worker (funciona com o app em segundo plano); cai para Notification direta.
  navigator.serviceWorker?.getRegistration?.().then((reg) => {
    if (reg) void reg.showNotification(title, { body, icon: '/icons/icon-192.png', tag: 'ritmo-lembrete' });
    else new Notification(title, { body, icon: '/icons/icon-192.png', tag: 'ritmo-lembrete' });
  }).catch(() => {
    /* sem notificação disponível: o aviso simplesmente não aparece */
  });
}
