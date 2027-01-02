/* LexiGo service worker: makes the installed app open and work offline.
   - The app page is fetched fresh when online, and served from the cache
     when offline, so updates arrive at once and nothing breaks offline.
   - Other files (pictures, scripts, word lists, fonts, PDF tools) are
     served from the cache and refreshed in the background.
   - /api/ calls (AI import, Telegram, cloud sync) always go to the network. */
const VERSION = 'lexigo-v6';
const CORE = [
  '/', '/index.html', '/legacy/lexigo.html', '/legacy/lexify-promo.js', '/legacy/lexify-qr.svg', '/legacy/lexify-icon.png',
  '/site.webmanifest', '/favicon.ico', '/favicon-32.png', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png',
  '/assets/html2canvas.min.js', '/assets/battle-applause.mp3'
];
const WORD_BANK = ['/word-bank/adult-mt-advanced-lessons-89-104.json','/word-bank/adult-mt-beginner-lessons-9-24.json','/word-bank/adult-mt-elementary-lessons-25-40.json','/word-bank/adult-mt-intermediate-lessons-65-88.json','/word-bank/adult-mt-pre-intermediate-lessons-41-64.json','/word-bank/adult-mt-starter-lessons-1-8.json','/word-bank/adult-starter-lessons-1-8.json','/word-bank/adult-vt-advanced-lessons-89-104.json','/word-bank/adult-vt-beginner-lessons-9-24.json','/word-bank/adult-vt-elementary-lessons-25-40.json','/word-bank/adult-vt-intermediate-lessons-65-88.json','/word-bank/adult-vt-pre-intermediate-lessons-41-64.json','/word-bank/adult-vt-starter-lessons-1-8.json','/word-bank/kids-1-lessons-1-36.json','/word-bank/kids-1-lessons-109-144.json','/word-bank/kids-1-lessons-145-180.json','/word-bank/kids-1-lessons-37-72.json','/word-bank/kids-1-lessons-73-108.json','/word-bank/kids-2-lessons-1-192.json','/word-bank/new-kids-1-beginner-1-lessons-1-12.json','/word-bank/new-kids-1-beginner-2-lessons-13-24.json','/word-bank/new-kids-1-beginner-3-lessons-25-36.json','/word-bank/new-kids-1-elementary-1-lessons-37-48.json','/word-bank/new-kids-1-elementary-2-lessons-49-60.json','/word-bank/new-kids-1-elementary-3-lessons-61-72.json','/word-bank/new-kids-1-pre-intermediate-1-lessons-73-84.json','/word-bank/new-kids-1-pre-intermediate-2-lessons-85-96.json','/word-bank/new-kids-1-pre-intermediate-3-lessons-97-108.json','/word-bank/new-kids-1-intermediate-1-lessons-109-120.json','/word-bank/new-kids-1-intermediate-2-lessons-121-132.json','/word-bank/new-kids-1-intermediate-3-lessons-133-144.json','/word-bank/new-kids-1-advanced-1-lessons-145-156.json','/word-bank/new-kids-1-advanced-2-lessons-157-168.json','/word-bank/new-kids-1-advanced-3-lessons-169-180.json'];
const CDN_HOSTS = ['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(CORE);
    self.skipWaiting();
    // Word lists are large; fetch them after install without blocking it.
    cache.addAll(WORD_BANK).catch(() => {});
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(request);
    if (res && res.ok) cache.put(request, res.clone());
    return res;
  } catch (e) {
    return (await cache.match(request, { ignoreSearch: true })) || (fallbackUrl && await cache.match(fallbackUrl)) || Response.error();
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(request);
  const refresh = fetch(request).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
    return res;
  }).catch(() => cached);
  return cached || refresh;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/')) return;
    if (req.mode === 'navigate') { event.respondWith(networkFirst(req, '/index.html')); return; }
    if (url.pathname.endsWith('.html')) { event.respondWith(networkFirst(req)); return; }
    event.respondWith(staleWhileRevalidate(req));
    return;
  }
  if (CDN_HOSTS.includes(url.hostname)) event.respondWith(staleWhileRevalidate(req));
});
