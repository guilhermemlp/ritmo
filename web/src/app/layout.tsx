import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { RegisterSW } from '@/components/RegisterSW';
import { INSTALL_CAPTURE_SCRIPT } from '@/lib/utils/platform';
import { THEME_BG } from '@/lib/theme-colors';

export const metadata: Metadata = {
  title: 'Ritmo',
  description: 'Diário curto de sono, energia, humor e episódios. Seus dados ficam só no seu aparelho.',
  manifest: '/manifest.webmanifest',
  icons: { apple: '/icons/apple-touch-icon.png' },
};

// viewportFit cover: o app vai até as bordas (atrás das barras do sistema); o CSS já recua o
// conteúdo com env(safe-area-inset-*). A cor das barras segue o tema do sistema na primeira
// carga; depois o AppShell aplica o tema escolhido em Ajustes.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: THEME_BG.light },
    { media: '(prefers-color-scheme: dark)', color: THEME_BG.dark },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }): ReactNode {
  return (
    <html lang="pt-BR" data-theme="light">
      <head>
        {/* Guarda o convite de instalação do Chrome antes de o React montar (ele dispara uma vez só). */}
        <script dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE_SCRIPT }} />
      </head>
      <body>
        <RegisterSW />
        {children}
      </body>
    </html>
  );
}
