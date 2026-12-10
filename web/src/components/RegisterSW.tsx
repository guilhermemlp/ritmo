'use client';

import { useEffect } from 'react';
import { listenInstallPrompt } from '@/lib/utils/platform';

/** Registra o service worker só em produção, para o app abrir sem internet. */
export function RegisterSW(): null {
  useEffect(() => {
    const stopInstall = listenInstallPrompt();
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        /* sem service worker o app continua funcionando online */
      });
    }
    return stopInstall;
  }, []);
  return null;
}
