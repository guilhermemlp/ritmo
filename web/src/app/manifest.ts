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
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
