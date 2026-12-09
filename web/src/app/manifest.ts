import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Ritmo',
    short_name: 'Ritmo',
    description: 'Diário curto de sono, energia, humor e episódios.',
    lang: 'pt-BR',
    start_url: '/hoje',
    display: 'standalone',
    background_color: '#F5F2EC',
    theme_color: '#F5F2EC',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
}
