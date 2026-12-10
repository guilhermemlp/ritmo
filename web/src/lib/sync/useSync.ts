'use client';
/**
 * Sync no app: estado para a tela de Ajustes e sincronização automática.
 * Roda ao abrir o app, ao voltar para ele, ao reconectar, a cada minuto com o app aberto
 * e 2 s depois de cada alteração local. Sem push em segundo plano (backend-contracts.md §7.4).
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { db, type SyncConfig } from '@/lib/db';
import { runStoredSync } from './engine';
import { configuredTransport } from './transport';

export interface SyncStatus { config?: SyncConfig; pending: number }

export function useSyncStatus(): SyncStatus {
  return useLiveQuery(
    async () => ({ config: await db().syncMeta.get('config'), pending: await db().outbox.count() }),
    [],
    { pending: 0 },
  );
}

export function useAutoSync(ready: boolean): void {
  const { config, pending } = useSyncStatus();
  const on = ready && !!config?.enabled;

  useEffect(() => {
    if (!on) return;
    const transport = configuredTransport();
    if (!transport) return;
    const run = (): void => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) void runStoredSync(transport);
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
    const transport = configuredTransport();
    if (!transport) return;
    const t = setTimeout(() => void runStoredSync(transport), 2000);
    return () => clearTimeout(t);
  }, [on, pending]);
}
