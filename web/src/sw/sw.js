// Service worker do Ritmo: deixa o app abrir sem internet.
// Nada é enviado para fora: só guarda no aparelho as páginas e arquivos do próprio app.
// Servido por src/app/sw.js/route.ts, que troca __BUILD_ID__ a cada build: o arquivo muda
// a cada deploy, o navegador instala a versão nova e o `activate` apaga os caches antigos.
const VERSION = 'ritmo-__BUILD_ID__';
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
// Telas guardadas já na instalação, para abrirem sem internet mesmo logo depois de um deploy.
// As rotas com parâmetro (um dia do histórico, uma seção de Ajustes) caem em /hoje se não foram visitadas.
const ROUTES = ['/hoje', '/check-in', '/tendencias', '/padroes', '/historico', '/caderno', '/resumo', '/ajustes', '/pausa', '/bloqueio', '/onboarding'];
const FILES = ['/icon.svg', '/icons/icon-192.png', '/manifest.webmanifest'];
// JS e CSS que o HTML de cada tela referencia (<script src>, <link href>). Para em aspas, espaço e barra
// invertida (payload RSC escapado). Parênteses fazem parte do caminho: app/(app)/tendencias/page-….js.
const ASSET = /\/_next\/static\/[^"'\s\\]+/g;

async function precache() {
  const [pages, statics] = await Promise.all([caches.open(PAGES), caches.open(STATIC)]);
  const assets = new Set();
  await Promise.allSettled(FILES.map((url) => pages.add(url)));
  await Promise.allSettled(ROUTES.map(async (url) => {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return;
    const html = await res.clone().text();
    await pages.put(url, res);
    for (const [path] of html.matchAll(ASSET)) assets.add(path);
  }));
  await Promise.allSettled([...assets].map((url) => statics.add(url)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== STATIC && k !== PAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isStatic = (url) => url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/');

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC)).put(request, response.clone());
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: false });
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const fallback = await cache.match('/hoje');
      if (fallback) return fallback;
    }
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(isStatic(url) ? cacheFirst(request) : networkFirst(request));
});
