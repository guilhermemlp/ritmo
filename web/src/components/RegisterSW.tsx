'use client';

import { useEffect } from 'react';

/** Registra o service worker só em produção, para o app abrir sem internet. */
export function RegisterSW(): null {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      /* sem service worker o app continua funcionando online */
    });
  }, []);
  return null;
}
