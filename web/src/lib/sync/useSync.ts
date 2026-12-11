'use client';
/**
 * Conta no app: estado para as telas e salvamento automático.
 * Roda ao abrir o app, ao voltar para ele, ao reconectar, a cada minuto com o app aberto
 * e 2 s depois de cada alteração local. Sem trabalho em segundo plano com o app fechado.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { db, type SyncConfig } from '@/lib/db';
import { cloudConfigured, getClient } from './account';
import { runSync } from './engine';
import { supabaseTransport, type SyncTransport } from './transport';

export interface SyncStatus { config?: SyncConfig; pending: number }

export function useSyncStatus(): SyncStatus {
  return useLiveQuery(
    async () => ({ config: await db().syncMeta.get('config'), pending: await db().outbox.count() }),
    [],
    { pending: 0 },
  );
}

/** Transporte com a sessão atual, ou nada se a pessoa não estiver logada. */
export async function cloudTransport(): Promise<SyncTransport | null> {
  if (!cloudConfigured()) return null;
  const client = await getClient();
  const { data } = await client.auth.getSession();
  if (!data.session) {
    await db().syncMeta.update('config', { lastError: 'Sua sessão terminou. Entre de novo em Ajustes → Conta.' });
    return null;
  }
  // Sessão de outra conta (ex.: alguém entrou com outro e-mail): não mistura os registros.
  const cfg = await db().syncMeta.get('config');
  if (cfg?.userId && cfg.userId !== data.session.user.id) {
    await db().syncMeta.update('config', { lastError: 'Entre com a conta ligada a este aparelho em Ajustes → Conta.' });
    return null;
  }
  return supabaseTransport(client, data.session.user.id);
}

export function useAutoSync(ready: boolean): void {
  const { config, pending } = useSyncStatus();
  const on = ready && !!config?.enabled && cloudConfigured();

  useEffect(() => {
    if (!on) return;
    const run = (): void => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) void runSync(cloudTransport);
    };
    run();
    document.addEventListener('visibilitychange', run);
    window.addEventListener('online', run);
    const every = setInterval(run, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener('online', run);
      clearInterval(every);
    };
  }, [on]);

  useEffect(() => {
    if (!on || pending === 0) return;
    const t = setTimeout(() => void runSync(cloudTransport), 2000);
    return () => clearTimeout(t);
  }, [on, pending]);
}
