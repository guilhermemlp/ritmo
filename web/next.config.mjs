/** @type {import('next').NextConfig} */
// A conta (Supabase) é a única origem externa liberada, e só quando configurada.
const supabase = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  `connect-src 'self'${supabase ? ` ${supabase}` : ''}`,
  "frame-ancestors 'none'",
].join('; ');

const nextConfig = {
  reactStrictMode: true,
  // Versão do cache do service worker (src/app/sw.js/route.ts): o commit na Vercel, a hora do build no local.
  env: { RITMO_BUILD_ID: (process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 12) || String(Date.now()) },
  poweredByHeader: false,
  // Tendências e Padrões viraram seções do Acompanhar (RF-56): links salvos e o app instalado continuam funcionando.
  async redirects() {
    return [
      { source: '/tendencias', destination: '/acompanhar?secao=dimensoes', permanent: false },
      { source: '/padroes', has: [{ type: 'query', key: 'aba', value: 'episodios' }], destination: '/acompanhar?secao=relacoes&sub=episodios', permanent: false },
      { source: '/padroes', destination: '/acompanhar?secao=relacoes&sub=explorar', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ];
  },
};

export default nextConfig;
