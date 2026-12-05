const CACHE_NAME = 'wizzy-ai-v6';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/login.html',
  '/register.html',
  '/reset-password.html',
  '/dashboard.html',
  '/chat.html',
  '/workspace.html',
  '/image-studio.html',
  '/agent.html',
  '/data-studio.html',
  '/slides.html',
  '/workflows.html',
  '/tools.html',
  '/history.html',
  '/profile.html',
  '/admin.html',
  '/share.html',
  '/css/style.css',
  '/js/tailwind-config.js',
  '/js/config.js',
  '/js/voice.js',
  '/assets/logo-mark.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  // Network-first with cache fallback so updates load immediately when online
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
