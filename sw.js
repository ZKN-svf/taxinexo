// Veloster Capital — service worker (PWA)
// Guarda apenas o "casco" do site. Nunca cacheia /api/*, /db/* ou dados de usuário.
const CACHE = 'veloster-shell-v21';
const SHELL = [
  '/',
  '/cadastro',
  '/cliente',
  '/quem-somos',
  '/termos',
  '/style.css',
  '/style-premium.css',
  '/style-laranja.css',
  '/tema.css',
  '/tema.js',
  '/script.js?v=20261205c',
  '/pagamentos.js?v=20261205c',
  '/carrossel.js',
  '/app-banner.js',
  '/notificacoes.js',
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
  // Nunca intercepta URLs .html: o Pages redireciona para caminhos sem extensão.
  if (url.pathname.endsWith('.html')) return;
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});

self.addEventListener('push', (event) => {
  let dados = {};
  try { dados = event.data ? event.data.json() : {}; } catch (e) {}
  event.waitUntil(
    self.registration.showNotification(dados.title || 'Veloster Capital', {
      body: dados.body || '',
      icon: dados.icon || '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: dados.tag || 'veloster',
      data: { url: dados.url || '/cliente' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.includes('/cliente') && 'focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('/cliente');
    })
  );
});
