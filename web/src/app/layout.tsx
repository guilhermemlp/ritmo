import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Ritmo',
  description: 'Diário curto de sono, energia, humor e episódios. Seus dados ficam só no seu aparelho.',
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = { themeColor: '#F5F2EC', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }): ReactNode {
  return (
    <html lang="pt-BR" data-theme="light">
      <body>{children}</body>
    </html>
  );
}
