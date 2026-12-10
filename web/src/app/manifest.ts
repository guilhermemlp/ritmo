import type { MetadataRoute } from 'next';
import { THEME_BG } from '@/lib/theme-colors';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Ritmo',
    short_name: 'Ritmo',
    description: 'Diário curto de sono, energia, humor e episódios.',
    lang: 'pt-BR',
    start_url: '/hoje',
    display: 'standalone',
    // No app instalado, o Chrome para Android pinta a barra de navegação (faixa de baixo) com o
    // theme_color do manifesto, gravado na instalação e sem seguir o tema. Escuro combina com os dois
    // temas; a barra de status, em cima, segue o tema em tempo real (meta theme-color, AppShell).
    background_color: THEME_BG.dark,
    theme_color: THEME_BG.dark,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
}
