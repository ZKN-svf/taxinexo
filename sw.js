// Veloster Capital — service worker (PWA)
// Guarda apenas o "casco" do site. Nunca cacheia /api/*, /db/* ou dados de usuário.
const CACHE = 'veloster-shell-v1';
const SHELL = [
  '/',
  '/index.html',
  '/cadastro.html',
  '/cliente.html',
  '/style.css',
  '/style-premium.css',
  '/style-laranja.css',
  '/tema.css',
  '/tema.js',
  '/script.js',
  '/pagamentos.js',
  '/carrossel.js',
  '/brand-transparent.png',
  '/manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Nunca intercepta chamadas da API nem do banco.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/db/')) return;
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});
